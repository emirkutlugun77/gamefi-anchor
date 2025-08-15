import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { TOKEN_PROGRAM_ID } from '@solana/spl-token';
import './NFTDetail.css';

interface NFTDetailData {
  mint: PublicKey;
  owner: PublicKey;
  amount: number;
  templateName: string;
  metadata?: {
    name: string;
    symbol: string;
    description: string;
    image: string;
    attributes?: Array<{
      trait_type: string;
      value: string | number;
    }>;
  };
  mintAuthority?: PublicKey;
  freezeAuthority?: PublicKey;
  decimals: number;
  supply: number;
}

const NFTDetail: React.FC = () => {
  const { mintAddress } = useParams<{ mintAddress: string }>();
  const navigate = useNavigate();
  const { connection } = useConnection();
  const { publicKey } = useWallet();
  
  const [nft, setNft] = useState<NFTDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>('');
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    if (mintAddress) {
      fetchNFTDetails(mintAddress);
    }
  }, [mintAddress, connection]);

  const fetchNFTDetails = async (mintAddr: string) => {
    try {
      setLoading(true);
      setError('');
      
      console.log('🔍 Fetching NFT details for mint:', mintAddr);
      
      const mint = new PublicKey(mintAddr);
      
      // Get mint info
      const mintInfo = await connection.getAccountInfo(mint);
      if (!mintInfo) {
        throw new Error('NFT mint not found');
      }
      
      // Parse mint data
      const decimals = mintInfo.data[44];
      const mintAuthority = mintInfo.data.slice(4, 36);
      const supply = Number(Buffer.from(mintInfo.data.slice(36, 44)).readBigUInt64LE());
      
      console.log('🎫 Mint info:', { decimals, supply });
      
      // Get token accounts for this mint using getProgramAccounts
      const tokenAccounts = await connection.getProgramAccounts(
        TOKEN_PROGRAM_ID,
        {
          filters: [
            {
              dataSize: 165, // Token account data size
            },
            {
              memcmp: {
                offset: 0, // Mint address offset
                bytes: mint.toBase58(),
              },
            },
          ],
        }
      );
      console.log('🏦 Token accounts found:', tokenAccounts.length);
      
      let owner: PublicKey | null = null;
      let amount = 0;
      
      // Find the owner (account with amount > 0)
      for (const account of tokenAccounts) {
        const accountData = account.account.data;
        const accountAmount = Number(Buffer.from(accountData.slice(64, 72)).readBigUInt64LE());
        if (accountAmount > 0) {
          owner = new PublicKey(accountData.slice(32, 64));
          amount = accountAmount;
          break;
        }
      }
      
      if (!owner) {
        throw new Error('NFT owner not found');
      }
      
      console.log('👤 NFT owner found:', owner.toString());
      
      // Get template info from localStorage
      const mintTemplateKey = `mint_template_${mintAddr}`;
      const templateName = localStorage.getItem(mintTemplateKey) || 'Unknown Template';
      
      // Try to get metadata from template name or fallback
      let metadata = undefined;
      
      // Check if we have stored template metadata
      const allTemplates = localStorage.getItem('nft_templates');
      if (allTemplates) {
        try {
          const templates = JSON.parse(allTemplates);
          const template = templates.find((t: any) => t.name === templateName);
          if (template?.metadata) {
            metadata = template.metadata;
          }
        } catch (e) {
          console.warn('Failed to parse stored templates');
        }
      }
      
      const nftData: NFTDetailData = {
        mint,
        owner,
        amount,
        templateName,
        metadata,
        mintAuthority: new PublicKey(mintAuthority),
        decimals,
        supply
      };
      
      setNft(nftData);
      console.log('✅ NFT details loaded:', nftData);
      
    } catch (err: any) {
      console.error('❌ Error fetching NFT details:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    // Could add a toast notification here
  };

  const handleBackClick = () => {
    navigate(-1);
  };

  if (loading) {
    return (
      <div className="nft-detail-container">
        <div className="loading-state">
          <div className="spinner">⏳</div>
          <h2>Loading NFT Details...</h2>
        </div>
      </div>
    );
  }

  if (error || !nft) {
    return (
      <div className="nft-detail-container">
        <div className="error-state">
          <h2>❌ Error Loading NFT</h2>
          <p>{error || 'NFT not found'}</p>
          <button onClick={handleBackClick} className="back-button">
            ← Go Back
          </button>
        </div>
      </div>
    );
  }

  const isOwner = publicKey && nft.owner.equals(publicKey);

  return (
    <div className="nft-detail-container">
      {/* Header */}
      <div className="nft-header">
        <button onClick={handleBackClick} className="back-button">
          ← Back to Collection
        </button>
        <div className="ownership-badge">
          {isOwner ? (
            <span className="owned">🎭 You own this NFT</span>
          ) : (
            <span className="not-owned">👤 Owned by {nft.owner.toString().slice(0, 8)}...</span>
          )}
        </div>
      </div>

      <div className="nft-content">
        {/* Image Section */}
        <div className="nft-image-section">
          <div className="nft-main-image">
            {nft.metadata?.image && !imageError ? (
              <img 
                src={nft.metadata.image} 
                alt={nft.metadata.name}
                onError={() => setImageError(true)}
              />
            ) : (
              <div className="placeholder-image">
                <span className="placeholder-icon">🎭</span>
                <p>No Image Available</p>
              </div>
            )}
          </div>
          
          {/* Template Badge */}
          <div className="template-badge">
            📦 {nft.templateName}
          </div>
        </div>

        {/* Details Section */}
        <div className="nft-details-section">
          <div className="nft-title">
            <h1>{nft.metadata?.name || 'Unnamed NFT'}</h1>
            <p className="nft-symbol">{nft.metadata?.symbol || 'NFT'}</p>
          </div>

          {nft.metadata?.description && (
            <div className="nft-description">
              <h3>Description</h3>
              <p>{nft.metadata.description}</p>
            </div>
          )}

          {/* Attributes */}
          {nft.metadata?.attributes && nft.metadata.attributes.length > 0 && (
            <div className="nft-attributes">
              <h3>Attributes</h3>
              <div className="attributes-grid">
                {nft.metadata.attributes.map((attr, index) => (
                  <div key={index} className="attribute-card">
                    <div className="attribute-type">{attr.trait_type}</div>
                    <div className="attribute-value">{attr.value}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Technical Details */}
          <div className="technical-details">
            <h3>Technical Details</h3>
            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">Mint Address:</span>
                <span 
                  className="detail-value clickable" 
                  onClick={() => copyToClipboard(nft.mint.toString())}
                  title="Click to copy"
                >
                  {nft.mint.toString().slice(0, 8)}...{nft.mint.toString().slice(-8)}
                  📋
                </span>
              </div>
              
              <div className="detail-item">
                <span className="detail-label">Owner:</span>
                <span 
                  className="detail-value clickable"
                  onClick={() => copyToClipboard(nft.owner.toString())}
                  title="Click to copy"
                >
                  {nft.owner.toString().slice(0, 8)}...{nft.owner.toString().slice(-8)}
                  📋
                </span>
              </div>
              
              <div className="detail-item">
                <span className="detail-label">Amount:</span>
                <span className="detail-value">{nft.amount}</span>
              </div>
              
              <div className="detail-item">
                <span className="detail-label">Decimals:</span>
                <span className="detail-value">{nft.decimals}</span>
              </div>
              
              <div className="detail-item">
                <span className="detail-label">Total Supply:</span>
                <span className="detail-value">{nft.supply}</span>
              </div>
              
              {nft.mintAuthority && (
                <div className="detail-item">
                  <span className="detail-label">Mint Authority:</span>
                  <span 
                    className="detail-value clickable"
                    onClick={() => copyToClipboard(nft.mintAuthority!.toString())}
                    title="Click to copy"
                  >
                    {nft.mintAuthority.toString().slice(0, 8)}...{nft.mintAuthority.toString().slice(-8)}
                    📋
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="nft-actions">
            <button 
              onClick={() => window.open(`https://explorer.solana.com/address/${nft.mint.toString()}?cluster=devnet`, '_blank')}
              className="action-button secondary"
            >
              🔍 View on Explorer
            </button>
            
            {isOwner && (
              <button 
                className="action-button primary"
                onClick={() => {
                  // TODO: Implement transfer functionality
                  alert('Transfer functionality coming soon!');
                }}
              >
                📤 Transfer NFT
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default NFTDetail; 