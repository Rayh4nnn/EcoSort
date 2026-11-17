
const connectButton = document.getElementById("connectWallet");
const disconnectButton = document.getElementById("disconnectWallet");

const walletStatus = document.getElementById("walletStatus");
const walletInfo = document.getElementById("walletInfo");

const walletAddress = document.getElementById("walletAddress");
const walletNetwork = document.getElementById("walletNetwork");
const walletChainId = document.getElementById("walletChainId");

let currentAccount = null;

function getNetworkName(chainId) {
    const networks = {
        "0x1": "Ethereum Mainnet",
        "0xaa36a7": "Sepolia Testnet",
        "0x89": "Polygon Mainnet",
        "0x13882": "Polygon Amoy Testnet",
        "0x38": "BNB Smart Chain",
        "0x61": "BNB Testnet"
    };

    return networks[chainId.toLowerCase()] || "Unknown Network";
}

function updateWallet(account, chainId) {
    currentAccount = account;

    if (!account) {
        walletInfo.hidden = true;
        disconnectButton.hidden = true;
        connectButton.hidden = false;
        connectButton.disabled = false;
        connectButton.textContent = "Connect MetaMask";
        walletStatus.textContent = "Wallet belum terhubung.";
        return;
    }

    walletAddress.textContent =
        account.slice(0, 6) + "..." + account.slice(-4);

    walletNetwork.textContent = getNetworkName(chainId);
    walletChainId.textContent = chainId;

    walletInfo.hidden = false;
    disconnectButton.hidden = false;
    connectButton.hidden = true;

    walletStatus.textContent = "Wallet berhasil terhubung.";
}

async function connectWallet() {
    if (!window.ethereum) {
        walletStatus.textContent =
            "MetaMask belum terpasang. Silakan instal ekstensi MetaMask terlebih dahulu.";
        return;
    }

    try {
        connectButton.disabled = true;
        connectButton.textContent = "Menghubungkan...";

        const accounts = await window.ethereum.request({
            method: "eth_requestAccounts"
        });

        const chainId = await window.ethereum.request({
            method: "eth_chainId"
        });

        if (accounts.length > 0) {
            updateWallet(accounts[0], chainId);
        }

    } catch (error) {
        if (error.code === 4001) {
            walletStatus.textContent =
                "Permintaan koneksi ditolak oleh pengguna.";
        } else {
            walletStatus.textContent =
                "Koneksi gagal: " + error.message;
        }

        connectButton.disabled = false;
        connectButton.textContent = "Connect MetaMask";
    }
}

function disconnectWallet() {
    // Hanya mereset tampilan halaman.
    // Izin koneksi di MetaMask tidak dicabut.
    currentAccount = null;
    updateWallet(null, null);
}

connectButton.addEventListener("click", connectWallet);
disconnectButton.addEventListener("click", disconnectWallet);

// Memperbarui tampilan jika akun MetaMask berubah.
if (window.ethereum) {
    window.ethereum.on("accountsChanged", (accounts) => {
        if (accounts.length === 0) {
            updateWallet(null, null);
        } else {
            window.ethereum.request({
                method: "eth_chainId"
            }).then((chainId) => {
                updateWallet(accounts[0], chainId);
            });
        }
    });

    // Memperbarui informasi jika jaringan berubah.
    window.ethereum.on("chainChanged", async (chainId) => {
        if (currentAccount) {
            updateWallet(currentAccount, chainId);
        }
    });
}