// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title EcoSortCards1155
 * @notice Kartu edukasi pemilahan sampah (soulbound ERC-1155).
 *         Kategori: 0 = Organik, 1 = Plastik, 2 = Kertas.
 *         Kartu non-transferable: transfer antar wallet di-revert.
 *         Mint dan distribusi oleh kurator tetap diizinkan.
 */
contract EcoSortCards1155 is ERC1155, Ownable, ReentrancyGuard {
    // ─── State ────────────────────────────────────────────────────────────────

    struct Card {
        uint8   category;
        uint256 maxSupply;
        uint256 minted;
        bytes32 imageHash;
        string  uri;
        bool    active;
    }

    uint256 public nextTokenId = 1;

    mapping(uint256 => Card)    public cards;
    mapping(address => bool)    public curators;
    mapping(bytes32 => bool)    public usedImageHash;

    /// @dev wallet → tokenId → sudah punya edisi?
    mapping(address => mapping(uint256 => bool)) private _hasMinted;

    // ─── Events ───────────────────────────────────────────────────────────────

    event CardCreated(
        uint256 indexed tokenId,
        uint8           category,
        uint256         maxSupply,
        bytes32         imageHash,
        string          uri,
        address indexed curator
    );

    event EditionMinted(
        uint256 indexed tokenId,
        address indexed to,
        uint256         editionNumber
    );

    event CuratorUpdated(address indexed account, bool status);
    event CardActiveChanged(uint256 indexed tokenId, bool active);

    // ─── Errors ───────────────────────────────────────────────────────────────

    error NotCurator();
    error NotOwner();
    error InvalidCategory();
    error InvalidMaxSupply();
    error ImageHashUsed();
    error CardNotActive();
    error QuotaExceeded();
    error AlreadyMinted();
    error InvalidTokenId();
    error SoulboundTransfer();

    // ─── Constructor ──────────────────────────────────────────────────────────

    constructor() ERC1155("") Ownable(msg.sender) {}

    // ─── Modifiers ────────────────────────────────────────────────────────────

    modifier onlyCurator() {
        if (!curators[msg.sender]) revert NotCurator();
        _;
    }

    // ─── Admin ────────────────────────────────────────────────────────────────

    /**
     * @notice Tambah atau cabut status kurator.
     */
    function setCuratorStatus(address account, bool status) external onlyOwner {
        curators[account] = status;
        emit CuratorUpdated(account, status);
    }

    /**
     * @notice Aktifkan atau nonaktifkan kartu (mencegah mint baru).
     */
    function setCardActive(uint256 tokenId, bool active) external onlyOwner {
        if (tokenId == 0 || tokenId >= nextTokenId) revert InvalidTokenId();
        cards[tokenId].active = active;
        emit CardActiveChanged(tokenId, active);
    }

    // ─── Core ─────────────────────────────────────────────────────────────────

    /**
     * @notice Kurator membuat kartu baru.
     * @param category  0 = Organik, 1 = Plastik, 2 = Kertas
     * @param maxSupply Jumlah edisi, harus antara 1 dan 1000 (inklusif)
     * @param imageHash SHA-256 gambar asli (satu gambar = satu kartu)
     * @param tokenUri  URI metadata (ipfs://<metadataCid>)
     */
    function createCard(
        uint8   category,
        uint256 maxSupply,
        bytes32 imageHash,
        string  calldata tokenUri
    ) external onlyCurator returns (uint256 tokenId) {
        if (category > 2)                       revert InvalidCategory();
        if (maxSupply == 0 || maxSupply > 1000) revert InvalidMaxSupply();
        if (usedImageHash[imageHash])           revert ImageHashUsed();

        usedImageHash[imageHash] = true;

        tokenId = nextTokenId++;
        cards[tokenId] = Card({
            category:  category,
            maxSupply: maxSupply,
            minted:    0,
            imageHash: imageHash,
            uri:       tokenUri,
            active:    true
        });

        emit CardCreated(tokenId, category, maxSupply, imageHash, tokenUri, msg.sender);
    }

    /**
     * @notice Siapa pun bisa mint satu edisi dari kartu yang aktif.
     *         Syarat: kartu aktif, kuota belum habis, belum pernah mint kartu ini.
     */
    function mintEdition(uint256 tokenId) external nonReentrant {
        _doMint(tokenId, msg.sender);
    }

    /**
     * @notice Kurator mendistribusikan edisi ke banyak wallet sekaligus.
     *         Setiap penerima harus memenuhi syarat yang sama dengan mintEdition.
     */
    function distribute(
        uint256   tokenId,
        address[] calldata recipients
    ) external onlyCurator nonReentrant {
        uint256 len = recipients.length;
        for (uint256 i = 0; i < len; ) {
            _doMint(tokenId, recipients[i]);
            unchecked { ++i; }
        }
    }

    // ─── View ─────────────────────────────────────────────────────────────────

    /**
     * @notice Sisa kuota edisi yang bisa di-mint.
     */
    function remaining(uint256 tokenId) external view returns (uint256) {
        return cards[tokenId].maxSupply - cards[tokenId].minted;
    }

    /**
     * @notice Cek apakah alamat terdaftar sebagai kurator.
     */
    function isCurator(address account) external view returns (bool) {
        return curators[account];
    }

    /**
     * @notice URI metadata token; override ERC-1155 standar.
     */
    function uri(uint256 tokenId) public view override returns (string memory) {
        return cards[tokenId].uri;
    }

    // ─── Soulbound — blokir transfer antar wallet ─────────────────────────────

    /**
     * @dev Override _update untuk memblokir transfer.
     *      Mint (from == address(0)) dan burn (to == address(0)) tetap boleh.
     *      Distribusi oleh kurator juga mint, bukan transfer, sehingga aman.
     */
    function _update(
        address from,
        address to,
        uint256[] memory ids,
        uint256[] memory values
    ) internal override {
        // Blokir transfer: keduanya bukan address(0)
        if (from != address(0) && to != address(0)) revert SoulboundTransfer();
        super._update(from, to, ids, values);
    }

    // ─── Internal ─────────────────────────────────────────────────────────────

    function _doMint(uint256 tokenId, address to) internal {
        if (tokenId == 0 || tokenId >= nextTokenId) revert InvalidTokenId();

        Card storage card = cards[tokenId];
        if (!card.active)              revert CardNotActive();
        if (card.minted >= card.maxSupply) revert QuotaExceeded();
        if (_hasMinted[to][tokenId])   revert AlreadyMinted();

        _hasMinted[to][tokenId] = true;
        card.minted++;

        _mint(to, tokenId, 1, "");

        emit EditionMinted(tokenId, to, card.minted);
    }
}
