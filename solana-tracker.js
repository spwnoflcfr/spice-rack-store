// Solana Wallet & NFT Activity Tracker
// Live data fetcher for spice-rack-store

const SOLANA_ADDRESS = "9dKTnUGx1Nx4kxjN461QYJUVTWiiogNsW9oLg8jjGim2";
const RPC_URL = "https://api.mainnet-beta.solana.com";
const TOKEN_METADATA_PROGRAM_ID = "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s";

class SolanaTracker {
  constructor() {
    this.address = SOLANA_ADDRESS;
    this.init();
  }

  async init() {
    await this.loadAllData();
    this.setupAutoRefresh();
  }

  setupAutoRefresh() {
    // Refresh every 30 seconds
    setInterval(() => this.loadAllData(), 30000);
  }

  async rpcRequest(method, params) {
    try {
      const response = await fetch(RPC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method,
          params
        })
      });
      
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      const json = await response.json();
      if (json.error) {
        console.warn("RPC error:", json.error);
        return null;
      }
      return json.result;
    } catch (err) {
      console.error("RPC fetch failed:", err);
      return null;
    }
  }

  async getSolBalance() {
    const balance = await this.rpcRequest("getBalance", [this.address]);
    if (balance && balance.value !== undefined) {
      return balance.value / 1e9;
    }
    return null;
  }

  async getTokenAccounts() {
    const result = await this.rpcRequest("getTokenAccountsByOwner", [
      this.address,
      { programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" },
      { encoding: "jsonParsed" }
    ]);
    
    if (!result || !result.value) return [];
    
    const tokenData = [];
    for (let acc of result.value) {
      try {
        const info = acc.account.data.parsed.info;
        const mint = info.mint;
        const amount = info.tokenAmount.uiAmount;
        const decimals = info.tokenAmount.decimals;
        
        if (amount > 0 && decimals > 0) {
          tokenData.push({ mint, amount, decimals, symbol: null, name: null });
        }
      } catch (e) {
        // Skip malformed accounts
      }
    }
    
    await this.enrichTokenMetadata(tokenData);
    return tokenData;
  }

  async enrichTokenMetadata(tokenArray) {
    try {
      const response = await fetch("https://token.jup.ag/strict");
      if (!response.ok) return;
      const tokenList = await response.json();
      
      for (let token of tokenArray) {
        const found = tokenList.find(t => t.address === token.mint);
        if (found) {
          token.symbol = found.symbol || 'UNKNOWN';
          token.name = found.name || found.symbol || 'Unknown Token';
        } else {
          token.symbol = token.mint.slice(0, 4) + '...';
          token.name = 'Unknown Token';
        }
      }
    } catch (e) {
      console.warn("Token metadata enrichment failed", e);
      for (let token of tokenArray) {
        if (!token.symbol) {
          token.symbol = token.mint.slice(0, 4) + '..';
          token.name = 'Token';
        }
      }
    }
  }

  async getNFTs() {
    const result = await this.rpcRequest("getTokenAccountsByOwner", [
      this.address,
      { programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" },
      { encoding: "jsonParsed" }
    ]);
    
    if (!result || !result.value) return [];
    
    const nftCandidates = [];
    for (let acc of result.value) {
      try {
        const info = acc.account.data.parsed.info;
        const amount = info.tokenAmount.uiAmount;
        const decimals = info.tokenAmount.decimals;
        
        if (amount === 1 && decimals === 0) {
          nftCandidates.push({ mint: info.mint });
        }
      } catch (e) {}
    }
    
    const limited = nftCandidates.slice(0, 12);
    const nftMetadataList = [];
    
    for (let item of limited) {
      const metadata = await this.fetchNFTMetadata(item.mint);
      if (metadata) {
        nftMetadataList.push({
          mint: item.mint,
          name: metadata.name || 'Unnamed NFT',
          image: metadata.image || null,
        });
      }
    }
    
    return nftMetadataList;
  }

  async fetchNFTMetadata(mint) {
    try {
      // Using Helius API for better metadata retrieval
      const response = await fetch(`https://api.helius.xyz/v0/tokens/metadata?api-key=your-helius-api-key`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mintAccounts: [mint],
          includeOffChain: true
        })
      });
      
      if (response.ok) {
        const data = await response.json();
        if (data && data[0]) {
          const metadata = data[0];
          return {
            name: metadata.onChainMetadata?.metadata?.data?.name || 'NFT',
            image: metadata.offChainMetadata?.metadata?.image || metadata.onChainMetadata?.metadata?.data?.uri || null
          };
        }
      }
      
      // Fallback to basic metadata extraction
      return await this.extractBasicMetadata(mint);
    } catch (e) {
      console.warn("NFT metadata fetch error:", e);
      return this.extractBasicMetadata(mint);
    }
  }

  async extractBasicMetadata(mint) {
    try {
      // Simple metadata extraction via transaction history
      const signatures = await this.rpcRequest("getSignaturesForAddress", [
        mint,
        { limit: 1 }
      ]);
      
      return {
        name: `NFT ${mint.slice(0, 6)}...`,
        image: null
      };
    } catch (e) {
      return {
        name: `NFT ${mint.slice(0, 6)}...`,
        image: null
      };
    }
  }

  async getRecentActivity() {
    try {
      const signatures = await this.rpcRequest("getSignaturesForAddress", [
        this.address,
        { limit: 5 }
      ]);
      
      if (!signatures || signatures.length === 0) return [];
      
      return signatures.map(sig => ({
        signature: sig.signature.slice(0, 8) + '...',
        type: sig.err ? 'Failed' : 'Success',
        timestamp: sig.blockTime ? new Date(sig.blockTime * 1000).toLocaleString() : 'Recent',
        confirmationStatus: sig.confirmationStatus || 'confirmed'
      }));
    } catch (e) {
      console.error("Activity fetch error:", e);
      return [];
    }
  }

  async loadAllData() {
    try {
      const [sol, tokens, nfts, activity] = await Promise.all([
        this.getSolBalance(),
        this.getTokenAccounts(),
        this.getNFTs(),
        this.getRecentActivity()
      ]);
      
      this.renderBalance(sol);
      this.renderTokens(tokens);
      this.renderNFTs(nfts);
      this.renderActivity(activity);
    } catch (error) {
      console.error("Failed to load wallet data:", error);
    }
  }

  renderBalance(solAmount) {
    const balanceElement = document.getElementById('sol-balance');
    if (balanceElement) {
      balanceElement.textContent = solAmount !== null ? solAmount.toFixed(3) : '—.—';
    }
  }

  renderTokens(tokens) {
    const container = document.getElementById('token-list');
    const countElement = document.getElementById('token-count');
    
    if (countElement) {
      countElement.textContent = tokens.length;
    }
    
    if (container) {
      if (tokens.length === 0) {
        container.innerHTML = '<div class="tracker-empty">No tokens found</div>';
        return;
      }
      
      let html = '';
      tokens.slice(0, 5).forEach(token => {
        html += `
          <div class="tracker-token-item">
            <span class="token-symbol">${token.symbol || '?'}</span>
            <span class="token-amount">${token.amount.toFixed(2)}</span>
          </div>
        `;
      });
      container.innerHTML = html;
    }
  }

  renderNFTs(nfts) {
    const container = document.getElementById('nft-grid');
    if (container) {
      if (nfts.length === 0) {
        container.innerHTML = '<div class="tracker-empty">No NFTs found</div>';
        return;
      }
      
      let html = '';
      nfts.slice(0, 8).forEach(nft => {
        const imgContent = nft.image 
          ? `<img src="${nft.image}" alt="${nft.name}" onerror="this.style.display='none'">`
          : '<div class="nft-placeholder">NFT</div>';
        
        html += `
          <div class="tracker-nft-card">
            <div class="nft-image-container">${imgContent}</div>
            <div class="nft-name">${nft.name}</div>
          </div>
        `;
      });
      container.innerHTML = html;
    }
  }

  renderActivity(activities) {
    const container = document.getElementById('activity-feed');
    if (container) {
      if (activities.length === 0) {
        container.innerHTML = '<div class="tracker-empty">No recent activity</div>';
        return;
      }
      
      let html = '';
      activities.forEach(activity => {
        const statusClass = activity.type === 'Success' ? 'activity-success' : 'activity-failed';
        html += `
          <div class="tracker-activity-item">
            <span class="activity-signature">${activity.signature}</span>
            <span class="activity-status ${statusClass}">${activity.type}</span>
            <span class="activity-time">${activity.timestamp}</span>
          </div>
        `;
      });
      container.innerHTML = html;
    }
  }
}

// Initialize tracker when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  new SolanaTracker();
});

// Export for module usage if needed
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SolanaTracker;
}
