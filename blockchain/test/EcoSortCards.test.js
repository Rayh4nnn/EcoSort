const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("EcoSortCards1155", function () {
  let contract;
  let owner, curator, user1, user2, user3;

  // Contoh imageHash unik per test
  const hash1 = ethers.encodeBytes32String("image_hash_1");
  const hash2 = ethers.encodeBytes32String("image_hash_2");
  const hash3 = ethers.encodeBytes32String("image_hash_3");
  const URI1  = "ipfs://QmFakeMetadataCid1";
  const URI2  = "ipfs://QmFakeMetadataCid2";

  beforeEach(async function () {
    [owner, curator, user1, user2, user3] = await ethers.getSigners();

    const Factory = await ethers.getContractFactory("EcoSortCards1155");
    contract = await Factory.deploy();
    await contract.waitForDeployment();

    // Daftarkan curator
    await contract.connect(owner).setCuratorStatus(curator.address, true);
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // createCard
  // ─────────────────────────────────────────────────────────────────────────────

  describe("createCard", function () {
    it("kurator dapat membuat kartu", async function () {
      await expect(
        contract.connect(curator).createCard(1, 10, hash1, URI1)
      ).to.not.be.reverted;

      const card = await contract.cards(1);
      expect(card.category).to.equal(1);
      expect(card.maxSupply).to.equal(10);
      expect(card.minted).to.equal(0);
      expect(card.imageHash).to.equal(hash1);
      expect(card.uri).to.equal(URI1);
      expect(card.active).to.be.true;
    });

    it("non-kurator tidak bisa membuat kartu", async function () {
      await expect(
        contract.connect(user1).createCard(0, 5, hash1, URI1)
      ).to.be.revertedWithCustomError(contract, "NotCurator");
    });

    it("kategori > 2 ditolak", async function () {
      await expect(
        contract.connect(curator).createCard(3, 5, hash1, URI1)
      ).to.be.revertedWithCustomError(contract, "InvalidCategory");
    });

    it("maxSupply = 0 ditolak", async function () {
      await expect(
        contract.connect(curator).createCard(0, 0, hash1, URI1)
      ).to.be.revertedWithCustomError(contract, "InvalidMaxSupply");
    });

    it("maxSupply > 1000 ditolak", async function () {
      await expect(
        contract.connect(curator).createCard(0, 1001, hash1, URI1)
      ).to.be.revertedWithCustomError(contract, "InvalidMaxSupply");
    });

    it("imageHash yang sudah dipakai ditolak (satu gambar = satu kartu)", async function () {
      await contract.connect(curator).createCard(0, 5, hash1, URI1);
      await expect(
        contract.connect(curator).createCard(1, 5, hash1, URI2)
      ).to.be.revertedWithCustomError(contract, "ImageHashUsed");
    });

    it("tokenId bertambah dengan benar (nextTokenId)", async function () {
      expect(await contract.nextTokenId()).to.equal(1);
      await contract.connect(curator).createCard(0, 5, hash1, URI1);
      expect(await contract.nextTokenId()).to.equal(2);
      await contract.connect(curator).createCard(1, 5, hash2, URI2);
      expect(await contract.nextTokenId()).to.equal(3);
    });

    it("event CardCreated ter-emit dengan argumen benar", async function () {
      await expect(
        contract.connect(curator).createCard(2, 50, hash1, URI1)
      )
        .to.emit(contract, "CardCreated")
        .withArgs(1, 2, 50, hash1, URI1, curator.address);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // mintEdition
  // ─────────────────────────────────────────────────────────────────────────────

  describe("mintEdition", function () {
    beforeEach(async function () {
      // Buat kartu dengan kuota 3
      await contract.connect(curator).createCard(1, 3, hash1, URI1);
    });

    it("mint sukses: saldo balanceOf bertambah", async function () {
      await contract.connect(user1).mintEdition(1);
      expect(await contract.balanceOf(user1.address, 1)).to.equal(1);
    });

    it("mint ganda oleh wallet yang sama ditolak", async function () {
      await contract.connect(user1).mintEdition(1);
      await expect(
        contract.connect(user1).mintEdition(1)
      ).to.be.revertedWithCustomError(contract, "AlreadyMinted");
    });

    it("kuota habis ditolak", async function () {
      await contract.connect(user1).mintEdition(1);
      await contract.connect(user2).mintEdition(1);
      await contract.connect(user3).mintEdition(1);
      // user ke-4
      const [,,,, user4] = await ethers.getSigners();
      await expect(
        contract.connect(user4).mintEdition(1)
      ).to.be.revertedWithCustomError(contract, "QuotaExceeded");
    });

    it("kartu nonaktif tidak bisa di-mint", async function () {
      await contract.connect(owner).setCardActive(1, false);
      await expect(
        contract.connect(user1).mintEdition(1)
      ).to.be.revertedWithCustomError(contract, "CardNotActive");
    });

    it("tokenId tidak valid ditolak", async function () {
      await expect(
        contract.connect(user1).mintEdition(999)
      ).to.be.revertedWithCustomError(contract, "InvalidTokenId");
    });

    it("event EditionMinted ter-emit dengan argumen benar", async function () {
      await expect(contract.connect(user1).mintEdition(1))
        .to.emit(contract, "EditionMinted")
        .withArgs(1, user1.address, 1);

      await expect(contract.connect(user2).mintEdition(1))
        .to.emit(contract, "EditionMinted")
        .withArgs(1, user2.address, 2);
    });

    it("remaining berkurang setelah mint", async function () {
      expect(await contract.remaining(1)).to.equal(3);
      await contract.connect(user1).mintEdition(1);
      expect(await contract.remaining(1)).to.equal(2);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // distribute
  // ─────────────────────────────────────────────────────────────────────────────

  describe("distribute", function () {
    beforeEach(async function () {
      await contract.connect(curator).createCard(0, 5, hash1, URI1);
    });

    it("kurator dapat distribusi ke banyak wallet", async function () {
      await contract.connect(curator).distribute(1, [user1.address, user2.address]);
      expect(await contract.balanceOf(user1.address, 1)).to.equal(1);
      expect(await contract.balanceOf(user2.address, 1)).to.equal(1);
    });

    it("non-kurator tidak bisa distribusi", async function () {
      await expect(
        contract.connect(user1).distribute(1, [user2.address])
      ).to.be.revertedWithCustomError(contract, "NotCurator");
    });

    it("distribusi menghormati kuota: penerima ke-N+1 ditolak", async function () {
      const signers = await ethers.getSigners();
      // Gunakan signers indeks 5-10 agar tidak bentrok dengan owner/curator/user1-3
      const recipients5 = signers.slice(5, 10).map(s => s.address);
      const extra       = signers[10];

      // kartu kuota 5; kirim ke 5 orang
      await contract.connect(curator).distribute(1, recipients5);
      // penerima ke-6 harus ditolak karena kuota habis
      await expect(
        contract.connect(curator).distribute(1, [extra.address])
      ).to.be.revertedWithCustomError(contract, "QuotaExceeded");
    });

    it("distribusi menghormati satu-per-wallet", async function () {
      await contract.connect(curator).distribute(1, [user1.address]);
      await expect(
        contract.connect(curator).distribute(1, [user1.address])
      ).to.be.revertedWithCustomError(contract, "AlreadyMinted");
    });

    it("event EditionMinted ter-emit untuk setiap penerima", async function () {
      const tx = await contract.connect(curator).distribute(1, [user1.address, user2.address]);
      await expect(tx)
        .to.emit(contract, "EditionMinted")
        .withArgs(1, user1.address, 1);
      await expect(tx)
        .to.emit(contract, "EditionMinted")
        .withArgs(1, user2.address, 2);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Transfer soulbound
  // ─────────────────────────────────────────────────────────────────────────────

  describe("soulbound — transfer antar wallet", function () {
    beforeEach(async function () {
      await contract.connect(curator).createCard(0, 5, hash1, URI1);
      await contract.connect(user1).mintEdition(1);
    });

    it("safeTransferFrom ditolak", async function () {
      await expect(
        contract.connect(user1).safeTransferFrom(user1.address, user2.address, 1, 1, "0x")
      ).to.be.revertedWithCustomError(contract, "SoulboundTransfer");
    });

    it("safeBatchTransferFrom ditolak", async function () {
      await expect(
        contract.connect(user1).safeBatchTransferFrom(user1.address, user2.address, [1], [1], "0x")
      ).to.be.revertedWithCustomError(contract, "SoulboundTransfer");
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // setCuratorStatus / setCardActive
  // ─────────────────────────────────────────────────────────────────────────────

  describe("setCuratorStatus", function () {
    it("owner dapat menambah dan mencabut kurator", async function () {
      await contract.connect(owner).setCuratorStatus(user1.address, true);
      expect(await contract.isCurator(user1.address)).to.be.true;

      await contract.connect(owner).setCuratorStatus(user1.address, false);
      expect(await contract.isCurator(user1.address)).to.be.false;
    });

    it("non-owner tidak bisa setCuratorStatus", async function () {
      await expect(
        contract.connect(user1).setCuratorStatus(user2.address, true)
      ).to.be.revertedWithCustomError(contract, "OwnableUnauthorizedAccount");
    });

    it("event CuratorUpdated ter-emit", async function () {
      await expect(contract.connect(owner).setCuratorStatus(user1.address, true))
        .to.emit(contract, "CuratorUpdated")
        .withArgs(user1.address, true);
    });
  });

  describe("setCardActive", function () {
    beforeEach(async function () {
      await contract.connect(curator).createCard(0, 5, hash1, URI1);
    });

    it("owner dapat menonaktifkan dan mengaktifkan kartu", async function () {
      await contract.connect(owner).setCardActive(1, false);
      expect((await contract.cards(1)).active).to.be.false;

      await contract.connect(owner).setCardActive(1, true);
      expect((await contract.cards(1)).active).to.be.true;
    });

    it("non-owner tidak bisa setCardActive", async function () {
      await expect(
        contract.connect(user1).setCardActive(1, false)
      ).to.be.revertedWithCustomError(contract, "OwnableUnauthorizedAccount");
    });

    it("tokenId tidak valid ditolak", async function () {
      await expect(
        contract.connect(owner).setCardActive(999, false)
      ).to.be.revertedWithCustomError(contract, "InvalidTokenId");
    });

    it("event CardActiveChanged ter-emit", async function () {
      await expect(contract.connect(owner).setCardActive(1, false))
        .to.emit(contract, "CardActiveChanged")
        .withArgs(1, false);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // uri()
  // ─────────────────────────────────────────────────────────────────────────────

  describe("uri()", function () {
    it("mengembalikan uri kartu yang benar", async function () {
      await contract.connect(curator).createCard(0, 5, hash1, URI1);
      expect(await contract.uri(1)).to.equal(URI1);
    });
  });
});
