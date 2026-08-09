// Solana Wallet & NFT Activity Tracker for spice-rack-store
// Matches the activity drawer HTML structure

const SOLANA_ADDRESS = "9dKTnUGx1Nx4kxjN461QYJUVTWiiogNsW9oLg8jjGim2";
const HELIUS_API_KEY = "3fad9298-c848-42b8-8c32-a4af401e4d67";
const RPC_URL = `https://mainnet.helius-rpc.com/?api-key=${HELIUS_API_KEY}`;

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
        if (info.tokenAmount.uiAmount > 0 && info.tokenAmount.decimals > 0) {
          tokenData.push({ mint: info.mint, amount: info.tokenAmount.uiAmount });
        }
      } catch (e) {}
    }
    return tokenData;
  }

  async getNFTs() {
    try {
      const response = await fetch(`https://mainnet.helius-rpc.com/?api-key=${HELIUS_API_KEY}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: "nft-fetch",
          method: "getAssetsByOwner",
          params: {
            ownerAddress: this.address,
            page: 1,
            limit: 12
          }
        })
      });
      
      if (!response.ok) throw new Error('Failed to fetch NFTs');
      const data = await response.json();
      
      if (data.result && data.result.items) {
        return data.result.items.map(item => ({
          mint: item.id,
          name: item.content?.metadata?.name || 'Unnamed NFT',
          image: item.content?.files?.[0]?.uri || item.content?.links?.image || null
        }));
      }
      return [];
    } catch (e) {
      console.warn("NFT fetch error:", e);
      return [];
    }
  }

  async getRecentActivity() {
    try {
      const signatures = await this.rpcRequest("getSignaturesForAddress", [
        this.address,
        { limit: 20 }
      ]);
      
      if (!signatures || signatures.length === 0) return [];
      
      const activities = [];
      for (let i = 0; i < Math.min(signatures.length, 10); i++) {
        const sig = signatures[i];
        let activityType = 'other';
        let detail = 'Transaction';
        
        try {
          const tx = await this.rpcRequest("getTransaction", [
            sig.signature,
            { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 }
          ]);
          
          if (tx && tx.meta) {
            const logs = tx.meta.logMessages ? tx.meta.logMessages.join(' ') : '';
            if (logs.includes('Metaplex') || logs.includes('metadata')) activityType = 'nft';
            else if (logs.includes('Tokenkeg') || logs.includes('transfer')) activityType = 'transfer';
            else if (logs.includes('Token') || logs.includes('mint')) activityType = 'token';
            
            if (tx.meta.preBalances && tx.meta.postBalances) {
              const preBal = tx.meta.preBalances[0] / 1e9;
              const postBal = tx.meta.postBalances[0] / 1e9;
              const diff = postBal - preBal;
              if (Math.abs(diff) > 0.0001) {
                detail = diff > 0 ? `+${diff.toFixed(4)} SOL` : `${diff.toFixed(4)} SOL`;
              }
            }
          }
        } catch (e) {}
        
        activities.push({
          signature: sig.signature,
          shortSig: sig.signature.slice(0, 6) + '...' + sig.signature.slice(-4),
          type: activityType,
          detail: detail,
          timestamp: sig.blockTime ? new Date(sig.blockTime * 1000) : null,
          status: sig.err ? 'Failed' : 'Success'
        });
      }
      return activities;
    } catch (e) {
      console.error("Activity fetch error:", e);
      return [];
    }
  }

  async loadAllData() {
    try {
      const [sol, nfts, tokens, activities] = await Promise.all([
        this.getSolBalance(),
        this.getNFTs(),
        this.getTokenAccounts(),
        this.getRecentActivity()
      ]);
      
      this.renderBalance(sol);
      this.renderTokenCount(tokens);
      this.renderNFTMiniRow(nfts);
      this.renderActivityFeed(activities);
      this.updateRefreshIndicator();
    } catch (error) {
      console.error("Failed to load wallet data:", error);
    }
  }

  renderBalance(solAmount) {
    const el = document.getElementById('sol-balance');
    if (el) {
      el.textContent = solAmount !== null ? solAmount.toFixed(3) : '---';
    }
  }

  renderTokenCount(tokens) {
    const el = document.getElementById('token-pill');
    if (el) {
      el.textContent = `${tokens.length} tokens`;
    }
  }

  renderNFTMiniRow(nfts) {
    const container = document.getElementById('nft-mini-row');
    if (!container) return;
    
    if (!nfts || nfts.length === 0) {
      container.innerHTML = '';
      return;
    }
    
    let html = '';
    nfts.slice(0, 8).forEach(nft => {
      if (nft.image) {
        html += `<div class="nft-mini-card"><img src="${nft.image}" alt="${nft.name}" onerror="this.parentElement.innerHTML='<div class=\\'nft-mini-placeholder\\'>NFT</div>';"></div>`;
      } else {
        html += `<div class="nft-mini-card"><div class="nft-mini-placeholder">NFT</div></div>`;
      }
    });
    container.innerHTML = html;
  }

  renderActivityFeed(activities) {
    const container = document.getElementById('activity-scroll-feed');
    if (!container) return;
    
    if (!activities || activities.length === 0) {
      container.innerHTML = '<div class="activity-empty-state">No recent activity</div>';
      return;
    }

    const badgeClasses = {
      nft: 'badge-nft',
      token: 'badge-token',
      transfer: 'badge-transfer',
      other: 'badge-other'
    };

    let html = '';
    activities.forEach(act => {
      const badgeClass = badgeClasses[act.type] || 'badge-other';
      const timeStr = act.timestamp ? act.timestamp.toLocaleString() : 'Recent';
      
      html += `
        <div class="activity-card">
          <div class="activity-card-header">
            <span class="activity-type-badge ${badgeClass}">${act.type.toUpperCase()}</span>
            <span class="activity-time-stamp">${timeStr}</span>
          </div>
          <div class="activity-detail">${act.detail}</div>
          <a href="https://solscan.io/tx/${act.signature}" target="_blank" class="activity-signature-link" title="${act.signature}">${act.shortSig}</a>
        </div>
      `;
    });
    container.innerHTML = html;
  }

  updateRefreshIndicator() {
    const el = document.getElementById('refresh-indicator');
    if (el) {
      el.textContent = `updated ${new Date().toLocaleTimeString()} • auto-refresh 30s`;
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
