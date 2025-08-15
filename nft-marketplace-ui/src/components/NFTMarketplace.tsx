import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import {
  PublicKey,
  Transaction,
  SystemProgram,
  Keypair,
  LAMPORTS_PER_SOL,
} from '@solana/web3.js';
import {
  getAssociatedTokenAddress,
  createAssociatedTokenAccountInstruction,
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from '@solana/spl-token';
import { SYSVAR_RENT_PUBKEY } from '@solana/web3.js';
import './NFTMarketplace.css';

const PROGRAM_ID = new PublicKey('FDQEzgFpxAaGAwTiox65HFbTL8XvnFpBRwyCmHSk7YQ6');

interface MarketplaceData {
  admin: PublicKey;
  feeBps: number;
  bump: number;
}

interface NFTTemplate {
  admin: PublicKey;
  price: number;
  name: string;
  symbol: string;
  uri: string;
  isActive: boolean;
  mintedCount: number;
  bump: number;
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
}

interface PresaleConfig {
  presaleMint: PublicKey;
  price: number;
  isActive: boolean;
  totalMinted: number;
  maxSupply: number;
  bump: number;
}

interface UserNFT {
  mint: PublicKey;
  templateName: string;
  amount: number;
  metadata?: {
    name: string;
    symbol: string;
    uri: string;
    image?: string;
    description?: string;
    attributes?: Array<{
      trait_type: string;
      value: string | number;
    }>;
  };
}

const NFTMarketplace: React.FC = () => {
  const navigate = useNavigate();
  const { connection } = useConnection();
  const { publicKey, signTransaction, connected } = useWallet();
  
  const [activeTab, setActiveTab] = useState<'admin' | 'marketplace' | 'my-nfts' | 'presale'>('presale');
  const [marketplace, setMarketplace] = useState<MarketplaceData | null>(null);
  const [templates, setTemplates] = useState<NFTTemplate[]>([]);
  const [userNFTs, setUserNFTs] = useState<UserNFT[]>([]);
  const [status, setStatus] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  
  // Presale states
  const [presaleConfig, setPresaleConfig] = useState<PresaleConfig | null>(null);
  const [hasAccessNFT, setHasAccessNFT] = useState<boolean | null>(null); // null = checking
  
  // State to track image load errors
  const [imageErrors, setImageErrors] = useState<Set<string>>(new Set());

  // Admin states for creating templates
  const [templateName, setTemplateName] = useState('');
  const [templateSymbol, setTemplateSymbol] = useState('');
  const [templateUri, setTemplateUri] = useState('');
  const [templatePrice, setTemplatePrice] = useState('');

  // Marketplace initialization
  const [paymentMint, setPaymentMint] = useState('');

     useEffect(() => {
     if (connected && publicKey) {
       fetchMarketplace();
       fetchTemplates();
     }
   }, [connected, publicKey, connection]);

     // Fetch user NFTs after templates are loaded
  useEffect(() => {
    if (connected && publicKey && templates.length > 0) {
      fetchUserNFTs();
    }
  }, [templates, connected, publicKey]);

  // Check access NFT on wallet connection
  useEffect(() => {
    if (connected && publicKey) {
      checkAccessNFT();
      fetchPresaleConfig();
    } else {
      setHasAccessNFT(false);
      setActiveTab('presale');
    }
  }, [connected, publicKey]);

  const getMarketplacePDA = () => {
    return PublicKey.findProgramAddressSync(
      [Buffer.from('marketplace')],
      PROGRAM_ID
    )[0];
  };

  const getTemplatePDA = (name: string) => {
    return PublicKey.findProgramAddressSync(
      [Buffer.from('nft_template'), Buffer.from(name)],
      PROGRAM_ID
    )[0];
  };

  const getPresaleConfigPDA = () => {
    return PublicKey.findProgramAddressSync(
      [Buffer.from('presale_config')],
      PROGRAM_ID
    )[0];
  };

  // Check if user has access NFT
  const checkAccessNFT = async () => {
    if (!publicKey) {
      setHasAccessNFT(false);
      return;
    }

    try {
      setHasAccessNFT(null); // Set to checking state
      console.log('🔍 Checking for access NFT...');
      
      // Get all token accounts owned by the user
      const tokenAccounts = await connection.getTokenAccountsByOwner(publicKey, {
        programId: TOKEN_PROGRAM_ID,
      });

      // Look for NFTs (tokens with decimals=0 and amount>0)
      for (const tokenAccount of tokenAccounts.value) {
        const accountData = await connection.getParsedAccountInfo(tokenAccount.pubkey);
        const parsedData = accountData.value?.data as any;
        
        if (parsedData?.parsed?.info?.tokenAmount?.decimals === 0 && 
            parsedData?.parsed?.info?.tokenAmount?.uiAmount > 0) {
          
          const mintAddress = parsedData.parsed.info.mint;
          console.log('🔍 Found NFT with mint:', mintAddress);
          
          // Check if this NFT has "GameFi Access Pass" metadata
          try {
            const metadataPDA = await PublicKey.findProgramAddress(
              [
                Buffer.from('metadata'),
                new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s').toBuffer(),
                new PublicKey(mintAddress).toBuffer(),
              ],
              new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s')
            );

            const metadataAccount = await connection.getAccountInfo(metadataPDA[0]);
            if (metadataAccount) {
              // Simple check for access pass - look for "GameFi Access Pass" in metadata
              const data = metadataAccount.data.toString();
              if (data.includes('GameFi Access Pass') || data.includes('GFAP')) {
                console.log('✅ Access NFT found!');
                setHasAccessNFT(true);
                setActiveTab('marketplace');
                return;
              }
            }
          } catch (error) {
            console.log('⚠️ Error checking metadata for mint:', mintAddress);
          }
        }
      }
      
      console.log('❌ No access NFT found');
      setHasAccessNFT(false);
      setActiveTab('presale');
      
    } catch (error) {
      console.error('Error checking access NFT:', error);
      setHasAccessNFT(false);
      setActiveTab('presale');
    }
  };

  // Fetch presale configuration
  const fetchPresaleConfig = async () => {
    try {
      const presaleConfigPDA = getPresaleConfigPDA();
      console.log('🔍 Fetching presale config:', presaleConfigPDA.toString());
      
      const account = await connection.getAccountInfo(presaleConfigPDA);
      
      if (account) {
        console.log('✅ Presale config found, data length:', account.data.length);
        
        // Parse presale config data (simplified parsing)
        const data = account.data;
        const presaleMint = new PublicKey(data.slice(8, 40));
        const price = data.readBigUInt64LE(40);
        const isActive = data[48] === 1;
        const totalMinted = data.readBigUInt64LE(49);
        const maxSupply = data.readBigUInt64LE(57);
        const bump = data[65];
        
        console.log('📊 Presale config:', {
          presaleMint: presaleMint.toString(),
          price: Number(price),
          isActive,
          totalMinted: Number(totalMinted),
          maxSupply: Number(maxSupply),
          bump
        });
        
        setPresaleConfig({
          presaleMint,
          price: Number(price),
          isActive,
          totalMinted: Number(totalMinted),
          maxSupply: Number(maxSupply),
          bump
        });
        
      } else {
        console.log('❌ Presale config not found');
        setPresaleConfig(null);
      }
    } catch (error) {
      console.error('Error fetching presale config:', error);
      setPresaleConfig(null);
    }
  };

  const fetchMetadata = async (uri: string, retries = 2) => {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        console.log(`🔍 Fetching metadata from: ${uri} (attempt ${attempt + 1}/${retries + 1})`);
        
        // Create timeout controller for better browser compatibility
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);
        
        const response = await fetch(uri, {
          signal: controller.signal,
          headers: {
            'Accept': 'application/json',
          }
        });
        
        clearTimeout(timeoutId);
        
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const metadata = await response.json();
        console.log('📋 Metadata fetched:', metadata);
        
        return {
          name: metadata.name || 'Unknown',
          symbol: metadata.symbol || 'UNK',
          description: metadata.description || '',
          image: metadata.image || '',
          attributes: metadata.attributes || []
        };
      } catch (error) {
        console.error(`❌ Error fetching metadata (attempt ${attempt + 1}):`, error);
        
        if (error instanceof Error && error.name === 'TimeoutError') {
          console.error('❌ Request timed out');
        }
        
        // If this is the last attempt, return fallback data
        if (attempt === retries) {
          return {
            name: 'Unknown',
            symbol: 'UNK', 
            description: 'Failed to load metadata',
            image: '',
            attributes: []
          };
        }
        
        // Wait before retrying (except on last attempt)
        if (attempt < retries) {
          await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
        }
      }
    }
    
    // Fallback if all retries failed (shouldn't reach here due to logic above)
    return {
      name: 'Unknown',
      symbol: 'UNK', 
      description: 'Failed to load metadata',
      image: '',
      attributes: []
    };
  };

     const fetchMarketplace = async () => {
     try {
       const marketplacePDA = getMarketplacePDA();
       console.log('🔍 Fetching marketplace at:', marketplacePDA.toString());
       
       const account = await connection.getAccountInfo(marketplacePDA);
       
       if (account) {
         console.log('✅ Marketplace account found, data length:', account.data.length);
         
         // Parse marketplace data (simplified)
         const data = account.data;
         const admin = new PublicKey(data.slice(8, 40));
         const feeBps = data.readUInt16LE(40);
         const bump = data[42];
         
         console.log('👑 Marketplace admin:', admin.toString());
         console.log('💰 Fee BPS:', feeBps);
         
         setMarketplace({ admin, feeBps, bump });
         setStatus('✅ Marketplace loaded');
       } else {
         console.log('❌ Marketplace account not found');
         setMarketplace(null);
         setStatus('❌ Marketplace not initialized');
       }
         } catch (error: any) {
      console.error('Error fetching marketplace:', error);
      if (error.message?.includes('Failed to fetch') || error.message?.includes('ERR_INTERNET_DISCONNECTED')) {
        console.error('❌ Network connectivity issue. Please check your internet connection and try again.');
        setStatus('❌ Network error. Please check your connection and refresh.');
      } else {
        setStatus('❌ Error fetching marketplace');
      }
    }
   };

     const fetchTemplates = async () => {
     try {
       setStatus('🔍 Loading NFT templates...');
       
       // Get all program accounts and filter for templates
       const allAccounts = await connection.getProgramAccounts(PROGRAM_ID);
       console.log('📊 Total program accounts found:', allAccounts.length);
       
       const foundTemplates: NFTTemplate[] = [];
       
       for (const account of allAccounts) {
         try {
           const data = account.account.data;
           
           // Check if this is a template account (discriminator check)
           const templateDiscriminator = [231, 223, 90, 227, 15, 53, 31, 177];
           const marketplaceDiscriminator = [70, 222, 41, 62, 78, 3, 32, 174];
           const accountDiscriminator = Array.from(data.slice(0, 8));
           
           console.log('🔍 Account discriminator:', accountDiscriminator);
           console.log('📋 Template discriminator:', templateDiscriminator);
           console.log('🏪 Marketplace discriminator:', marketplaceDiscriminator);
           
           const isTemplate = accountDiscriminator.every((byte, i) => byte === templateDiscriminator[i]);
           const isMarketplace = accountDiscriminator.every((byte, i) => byte === marketplaceDiscriminator[i]);
           
           if (isMarketplace) {
             console.log('🏪 Found marketplace account, skipping...');
             continue;
           }
           
           if (isTemplate) {
             console.log('✅ Found template account:', account.pubkey.toString());
             
             // Parse template data
             let offset = 8; // discriminator
             const admin = new PublicKey(data.slice(offset, offset + 32));
             offset += 32;
             const price = Number(Buffer.from(data.slice(offset, offset + 8)).readBigUInt64LE());
             offset += 8;
             
             // Get name, symbol, uri from the account data
             const nameLen = data.readUInt32LE(offset);
             offset += 4;
             const name = data.slice(offset, offset + nameLen).toString('utf8');
             offset += nameLen;
             
             const symbolLen = data.readUInt32LE(offset);
             offset += 4;
             const symbol = data.slice(offset, offset + symbolLen).toString('utf8');
             offset += symbolLen;
             
             const uriLen = data.readUInt32LE(offset);
             offset += 4;
             const uri = data.slice(offset, offset + uriLen).toString('utf8');
             offset += uriLen;
             
             const isActive = data[offset] === 1;
             offset += 1;
             const mintedCount = Number(Buffer.from(data.slice(offset, offset + 8)).readBigUInt64LE());
             
             // Validate parsed data
             if (name.length > 0 && symbol.length > 0 && /^[\x20-\x7E]*$/.test(name)) {
               const template: NFTTemplate = {
                 admin,
                 price,
                 name,
                 symbol, 
                 uri,
                 isActive,
                 mintedCount,
                 bump: 0
               };
               
               // Fetch metadata if URI is provided
               if (uri && uri.length > 0) {
                 try {
                   template.metadata = await fetchMetadata(uri);
                 } catch (error) {
                   console.warn(`⚠️ Failed to fetch metadata for ${name}:`, error);
                 }
               }
               
               foundTemplates.push(template);
               
               console.log('✅ Parsed template:', { 
                 name, 
                 symbol, 
                 price: price / 1e9 + ' SOL', 
                 mintedCount,
                 hasMetadata: !!template.metadata,
                 image: template.metadata?.image?.slice(0, 50) + '...'
               });
             }
           }
         } catch (parseError) {
           // Skip invalid accounts
           console.log('⚠️ Skipped invalid account:', account.pubkey.toString());
         }
       }
       
       console.log('📋 Total templates found:', foundTemplates.length);
       setTemplates(foundTemplates);
       setStatus(`✅ Found ${foundTemplates.length} templates!`);
       
       // Store templates in localStorage for NFT detail page
       localStorage.setItem('nft_templates', JSON.stringify(foundTemplates));
       
       // Clear image errors when templates change
       setImageErrors(new Set());
       
         } catch (error: any) {
      console.error('Error fetching templates:', error);
      if (error.message?.includes('Failed to fetch') || error.message?.includes('ERR_INTERNET_DISCONNECTED')) {
        console.error('❌ Network connectivity issue. Please check your internet connection and try again.');
        setStatus('❌ Network error. Please check your connection and refresh.');
      } else {
        setStatus('❌ Error fetching templates');
      }
      setTemplates([]);
    }
   };

     const fetchUserNFTs = async () => {
     try {
       if (!publicKey) return;
       setStatus('🔍 Loading your NFTs...');
       
       console.log('👤 Fetching NFTs for user:', publicKey.toString());
       
       // Get all token accounts owned by the user
       const tokenAccounts = await connection.getTokenAccountsByOwner(publicKey, {
         programId: TOKEN_PROGRAM_ID,
       });
       
       console.log('🏦 Found token accounts:', tokenAccounts.value.length);
       
       const userNFTs: UserNFT[] = [];
       
       for (const tokenAccount of tokenAccounts.value) {
         try {
           // Parse token account data
           const accountData = tokenAccount.account.data;
           
           // Token account structure: mint(32) + owner(32) + amount(8) + ...
           if (accountData.length < 72) continue;
           
           const mint = new PublicKey(accountData.slice(0, 32));
           const owner = new PublicKey(accountData.slice(32, 64));
           const amount = Number(Buffer.from(accountData.slice(64, 72)).readBigUInt64LE());
           
           console.log('🎫 Checking token account:');
           console.log('  Mint:', mint.toString());
           console.log('  Owner:', owner.toString());
           console.log('  Amount:', amount);
           
           // Check if it's an NFT (amount = 1 for NFTs, >0 for any token)
           if (amount > 0) {
             // Get mint info to check if it's an NFT (decimals = 0)
             try {
               const mintInfo = await connection.getAccountInfo(mint);
               if (mintInfo && mintInfo.data.length >= 82) {
                 const decimals = mintInfo.data[44]; // decimals is at offset 44
                 const mintAuthority = mintInfo.data.slice(4, 36);
                 
                 console.log('🔍 Mint info:');
                 console.log('  Decimals:', decimals);
                 console.log('  Mint Authority:', new PublicKey(mintAuthority).toString());
                 
                 // Check if this is an NFT from our marketplace (decimals = 0)
                 if (decimals === 0) {
                   // Check if mint authority is our marketplace PDA
                   const marketplacePDA = getMarketplacePDA();
                   const mintAuthorityPubkey = new PublicKey(mintAuthority);
                   
                                       if (mintAuthorityPubkey.equals(marketplacePDA)) {
                      console.log('✅ Found NFT from our marketplace!');
                      
                      // Try to find the template this NFT was minted from
                      let templateName = 'Unknown Template';
                      let templateData = null;
                      
                      // Strategy 1: Check localStorage for stored mint->template mapping
                      const mintTemplateKey = `mint_template_${mint.toString()}`;
                      const storedTemplateName = localStorage.getItem(mintTemplateKey);
                      
                      if (storedTemplateName) {
                        // Find template by stored name
                        templateData = templates.find(t => t.name === storedTemplateName);
                        if (templateData) {
                          templateName = storedTemplateName;
                          console.log('✅ Found stored template mapping:', {
                            mint: mint.toString().slice(0, 8) + '...',
                            template: templateName,
                            strategy: 'localStorage'
                          });
                        }
                      }
                      
                      // Strategy 2: Fallback to hash-based distribution
                      if (!templateData) {
                        const templatesWithMints = templates.filter(t => t.mintedCount > 0);
                        if (templatesWithMints.length > 0) {
                          // Create a more unique distribution based on mint address
                          const mintStr = mint.toString();
                          const mintHash = mintStr.split('').reduce((a, b) => {
                            a = ((a << 5) - a) + b.charCodeAt(0);
                            return a & a;
                          }, 0);
                          
                          const templateIndex = Math.abs(mintHash) % templatesWithMints.length;
                          templateData = templatesWithMints[templateIndex];
                          templateName = templateData.name;
                          
                          console.log('🎯 Matched NFT to template (fallback):', {
                            mint: mintStr.slice(0, 8) + '...',
                            template: templateName,
                            strategy: 'hash-based'
                          });
                        }
                      }
                      
                      const nftMetadata = {
                        name: templateData?.metadata?.name || `NFT from ${templateName}`,
                        symbol: templateData?.metadata?.symbol || 'NFT',
                        uri: templateData?.uri || '',
                        image: templateData?.metadata?.image || '',
                        description: templateData?.metadata?.description || '',
                        attributes: templateData?.metadata?.attributes || []
                      };
                      
                      userNFTs.push({
                        mint,
                        templateName,
                        amount,
                        metadata: nftMetadata
                      });
                      
                      console.log('📝 Added NFT:', { 
                        mint: mint.toString(), 
                        templateName, 
                        amount,
                        hasImage: !!nftMetadata.image,
                        image: nftMetadata.image?.slice(0, 50) + '...'
                      });
                    } else {
                      console.log('⚠️ NFT not from our marketplace, skipping...');
                    }
                 }
               }
             } catch (mintError) {
               console.error('❌ Error fetching mint info:', mintError);
             }
           }
           
         } catch (accountError) {
           console.error('❌ Error parsing token account:', accountError);
         }
       }
       
       console.log('📋 Total user NFTs found:', userNFTs.length);
       setUserNFTs(userNFTs);
       setStatus(`✅ Found ${userNFTs.length} NFTs in your collection!`);
       
       // Clear image errors when NFTs change  
       setImageErrors(prev => {
         const newErrors = new Set<string>();
         // Keep template errors, clear only NFT errors
         Array.from(prev).forEach(error => {
           if (error.startsWith('template-')) {
             newErrors.add(error);
           }
         });
         return newErrors;
       });
       
     } catch (error) {
       console.error('Error fetching user NFTs:', error);
       setStatus('❌ Error fetching NFTs');
       setUserNFTs([]);
     }
   };

  const initializeMarketplace = async () => {
    if (!publicKey || !signTransaction) return;

    try {
      setLoading(true);
      setStatus('🚀 Initializing marketplace...');

             const marketplacePDA = getMarketplacePDA();
       const feeBps = 250; // 2.5% fee

       console.log('🔧 Initializing marketplace...');
       console.log('📍 Marketplace PDA:', marketplacePDA.toString());
       console.log('👑 Admin:', publicKey.toString());

       // Create initialize marketplace instruction
      const initializeInstruction = {
        programId: PROGRAM_ID,
        keys: [
          { pubkey: marketplacePDA, isSigner: false, isWritable: true },
          { pubkey: publicKey, isSigner: true, isWritable: true },
          { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
        ],
                 data: Buffer.concat([
           Buffer.from([47, 81, 64, 0, 96, 56, 105, 7]), // initialize_marketplace discriminator from IDL
           Buffer.from(new Uint16Array([feeBps]).buffer),
         ]),
      };

      const transaction = new Transaction().add(initializeInstruction);
      const { blockhash } = await connection.getLatestBlockhash();
      transaction.recentBlockhash = blockhash;
      transaction.feePayer = publicKey;

      const signedTx = await signTransaction(transaction);
      const signature = await connection.sendRawTransaction(signedTx.serialize());
      
      await connection.confirmTransaction(signature, 'confirmed');
      setStatus('✅ Marketplace initialized successfully!');
      fetchMarketplace();
      
    } catch (error: any) {
      console.error('❌ Error initializing marketplace:', error);
      setStatus(`❌ Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const toggleTemplate = async (templateName: string, currentStatus: boolean) => {
    if (!publicKey || !signTransaction) return;

    try {
      setLoading(true);
      setStatus(`${currentStatus ? '🔴 Deactivating' : '🟢 Activating'} template...`);

      const marketplacePDA = getMarketplacePDA();
      const templatePDA = getTemplatePDA(templateName);

      console.log('🔄 Toggling template status...');
      console.log('📍 Template PDA:', templatePDA.toString());
      console.log('📊 Current Status:', currentStatus ? 'Active' : 'Inactive');

      // Create toggle template instruction
      const toggleInstruction = {
        programId: PROGRAM_ID,
        keys: [
          { pubkey: marketplacePDA, isSigner: false, isWritable: false },
          { pubkey: templatePDA, isSigner: false, isWritable: true },
          { pubkey: publicKey, isSigner: true, isWritable: true },
        ],
        data: Buffer.from([243, 168, 45, 68, 182, 239, 156, 211]), // toggle_template discriminator from IDL
      };

      const transaction = new Transaction().add(toggleInstruction);
      const { blockhash } = await connection.getLatestBlockhash();
      transaction.recentBlockhash = blockhash;
      transaction.feePayer = publicKey;

      const signedTx = await signTransaction(transaction);
      const signature = await connection.sendRawTransaction(signedTx.serialize());
      
      await connection.confirmTransaction(signature, 'confirmed');
      setStatus(`✅ Template ${currentStatus ? 'deactivated' : 'activated'} successfully!`);
      
      // Refresh templates
      await fetchTemplates();
      
    } catch (error: any) {
      console.error('❌ Error toggling template:', error);
      setStatus(`❌ Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const createTemplate = async () => {
    if (!publicKey || !signTransaction || !templateName || !templateSymbol || !templateUri || !templatePrice) {
      setStatus('❌ Please fill all template fields');
      return;
    }

    try {
      setLoading(true);
      setStatus('🎨 Creating NFT template...');

      const marketplacePDA = getMarketplacePDA();
             const templatePDA = getTemplatePDA(templateName);
       const priceInLamports = parseFloat(templatePrice) * LAMPORTS_PER_SOL;

       console.log('🎨 Creating template...');
       console.log('📍 Template PDA:', templatePDA.toString());
       console.log('📛 Name:', templateName);
       console.log('💰 Price:', priceInLamports, 'lamports');

       // Encode string data
      const nameBuffer = Buffer.from(templateName);
      const symbolBuffer = Buffer.from(templateSymbol);
      const uriBuffer = Buffer.from(templateUri);

             // Create template instruction with correct discriminator from IDL
       const createTemplateInstruction = {
         programId: PROGRAM_ID,
         keys: [
           { pubkey: marketplacePDA, isSigner: false, isWritable: false },
           { pubkey: templatePDA, isSigner: false, isWritable: true },
           { pubkey: publicKey, isSigner: true, isWritable: true },
           { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
           { pubkey: SYSVAR_RENT_PUBKEY, isSigner: false, isWritable: false },
         ],
         data: Buffer.concat([
           Buffer.from([200, 81, 160, 148, 15, 205, 199, 43]), // create_nft_template discriminator from IDL
           Buffer.from(new BigUint64Array([BigInt(priceInLamports)]).buffer),
           Buffer.from(new Uint32Array([nameBuffer.length]).buffer),
           nameBuffer,
           Buffer.from(new Uint32Array([symbolBuffer.length]).buffer),
           symbolBuffer,
           Buffer.from(new Uint32Array([uriBuffer.length]).buffer),
           uriBuffer,
         ]),
       };

      const transaction = new Transaction().add(createTemplateInstruction);
      const { blockhash } = await connection.getLatestBlockhash();
      transaction.recentBlockhash = blockhash;
      transaction.feePayer = publicKey;

             // Simulate transaction first
       console.log('🧪 Simulating transaction...');
       try {
         const simulation = await connection.simulateTransaction(transaction);
         console.log('📊 Simulation result:', simulation);
         
         if (simulation.value.err) {
           console.error('❌ Simulation failed:', simulation.value.err);
           console.error('📜 Logs:', simulation.value.logs);
           
           // Check for specific errors
           const logs = simulation.value.logs || [];
           const accountInUseError = logs.find(log => log.includes('already in use'));
           
           if (accountInUseError) {
             throw new Error(`Template with name "${templateName}" already exists! Please use a different name.`);
           }
           
           throw new Error(`Transaction simulation failed: ${JSON.stringify(simulation.value.err)}`);
         }
         
         console.log('✅ Simulation successful!');
         console.log('📜 Logs:', simulation.value.logs);
       } catch (simulationError) {
         console.error('❌ Simulation error:', simulationError);
         throw simulationError;
       }
       
       console.log('📝 Signing transaction...');
       const signedTx = await signTransaction(transaction);
       
       console.log('📤 Sending transaction...');
       const signature = await connection.sendRawTransaction(signedTx.serialize(), {
         maxRetries: 3,
         skipPreflight: false,
         preflightCommitment: 'processed'
       });
       
       console.log('✅ Transaction sent:', signature);
       setStatus(`🔄 Confirming transaction: ${signature.slice(0, 8)}...`);
       
       const confirmation = await connection.confirmTransaction(signature, 'confirmed');
       
       if (confirmation.value.err) {
         throw new Error(`Transaction failed: ${JSON.stringify(confirmation.value.err)}`);
       }
       
       console.log('✅ Transaction confirmed!');
       setStatus('✅ NFT template created successfully!');
      
      // Clear form
      setTemplateName('');
      setTemplateSymbol('');
      setTemplateUri('');
      setTemplatePrice('');
      
      fetchTemplates();
      
    } catch (error: any) {
      console.error('❌ Error creating template:', error);
      setStatus(`❌ Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

    const mintNFT = async (templateName: string, price: number) => {
    if (!publicKey || !signTransaction) return;

    try {
      setLoading(true);
      setStatus('⚡ Minting NFT...');

      const marketplacePDA = getMarketplacePDA();
      const templatePDA = getTemplatePDA(templateName);
      const nftMint = Keypair.generate();

      // Find the template to get its admin
      const template = templates.find(t => t.name === templateName);
      if (!template) {
        throw new Error(`Template "${templateName}" not found`);
      }

      // Store mint->template mapping for later retrieval
      const mintTemplateKey = `mint_template_${nftMint.publicKey.toString()}`;
      localStorage.setItem(mintTemplateKey, templateName);
       
       const buyerTokenAccount = await getAssociatedTokenAddress(
         nftMint.publicKey,
         publicKey
       );

       console.log('⚡ Minting NFT...');
       console.log('📍 Template PDA:', templatePDA.toString());
       console.log('🎫 NFT Mint:', nftMint.publicKey.toString());
       console.log('🏦 Buyer Token Account:', buyerTokenAccount.toString());
       console.log('💰 Price:', price, 'lamports');
       console.log('👤 Template Admin:', template.admin.toString());
       console.log('🏛️ Marketplace Admin:', marketplace?.admin?.toString() || 'N/A');

             // Create mint NFT instruction with correct discriminator from IDL
       const mintInstruction = {
         programId: PROGRAM_ID,
         keys: [
           { pubkey: marketplacePDA, isSigner: false, isWritable: false },
           { pubkey: templatePDA, isSigner: false, isWritable: true },
           { pubkey: nftMint.publicKey, isSigner: true, isWritable: true },
           { pubkey: buyerTokenAccount, isSigner: false, isWritable: true },
                     { pubkey: template.admin, isSigner: false, isWritable: true }, // template admin
          { pubkey: marketplace?.admin || publicKey, isSigner: false, isWritable: true }, // marketplace admin
           { pubkey: publicKey, isSigner: true, isWritable: true },
           { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
           { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
           { pubkey: ASSOCIATED_TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
           { pubkey: SYSVAR_RENT_PUBKEY, isSigner: false, isWritable: false },
         ],
         data: Buffer.from([211, 57, 6, 167, 15, 219, 35, 251]), // mint_nft discriminator from IDL
       };

      const transaction = new Transaction().add(mintInstruction);
      const { blockhash } = await connection.getLatestBlockhash();
      transaction.recentBlockhash = blockhash;
      transaction.feePayer = publicKey;

      // Sign with both wallet and mint keypair
      transaction.partialSign(nftMint);
      const signedTx = await signTransaction(transaction);
      const signature = await connection.sendRawTransaction(signedTx.serialize());
      
      await connection.confirmTransaction(signature, 'confirmed');
      setStatus(`✅ NFT minted successfully! Mint: ${nftMint.publicKey.toString()}`);
      
      // Refresh templates and user NFTs
      await fetchTemplates();
      await fetchUserNFTs();
      
    } catch (error: any) {
      console.error('❌ Error minting NFT:', error);
      setStatus(`❌ Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Initialize presale configuration
  const initializePresale = async () => {
    if (!publicKey || !signTransaction) {
      setStatus('❌ Please connect your wallet');
      return;
    }

    try {
      setLoading(true);
      setStatus('🎯 Initializing presale...');

      const marketplacePDA = getMarketplacePDA();
      const presaleConfigPDA = getPresaleConfigPDA();
      const presalePrice = 0.05 * LAMPORTS_PER_SOL; // 0.05 SOL
      const maxSupply = 1000;

      console.log('🎯 Initializing presale with:', {
        marketplacePDA: marketplacePDA.toString(),
        presaleConfigPDA: presaleConfigPDA.toString(),
        price: presalePrice,
        maxSupply
      });

      // Encode parameters
      const priceBuffer = Buffer.alloc(8);
      priceBuffer.writeBigUInt64LE(BigInt(presalePrice), 0);
      
      const maxSupplyBuffer = Buffer.alloc(8);
      maxSupplyBuffer.writeBigUInt64LE(BigInt(maxSupply), 0);

      const initializePresaleInstruction = {
        programId: PROGRAM_ID,
        keys: [
          { pubkey: marketplacePDA, isSigner: false, isWritable: false },
          { pubkey: presaleConfigPDA, isSigner: false, isWritable: true },
          { pubkey: publicKey, isSigner: true, isWritable: true },
          { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
        ],
        data: Buffer.concat([
          Buffer.from([9, 174, 12, 126, 150, 119, 68, 100]), // initialize_presale discriminator from IDL
          priceBuffer,
          maxSupplyBuffer
        ]),
      };

      const transaction = new Transaction().add(initializePresaleInstruction);
      const { blockhash } = await connection.getLatestBlockhash();
      transaction.recentBlockhash = blockhash;
      transaction.feePayer = publicKey;

      const signedTx = await signTransaction(transaction);
      const signature = await connection.sendRawTransaction(signedTx.serialize());
      
      await connection.confirmTransaction(signature, 'confirmed');
      
      console.log('✅ Presale initialized!');
      setStatus('✅ Presale initialized successfully!');
      
      fetchPresaleConfig();
      
    } catch (error: any) {
      console.error('❌ Error initializing presale:', error);
      setStatus(`❌ Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Mint presale NFT
  const mintPresaleNFT = async () => {
    if (!publicKey || !signTransaction || !presaleConfig) {
      setStatus('❌ Please connect your wallet and wait for presale to load');
      return;
    }

    try {
      setLoading(true);
      setStatus('🎫 Minting Access Pass...');

      const marketplacePDA = getMarketplacePDA();
      const presaleConfigPDA = getPresaleConfigPDA();
      const nftMint = Keypair.generate();
      
      const buyerTokenAccount = await getAssociatedTokenAddress(
        nftMint.publicKey,
        publicKey
      );

      const metadataPDA = await PublicKey.findProgramAddress(
        [
          Buffer.from('metadata'),
          new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s').toBuffer(),
          nftMint.publicKey.toBuffer(),
        ],
        new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s')
      );

      const mintPresaleInstruction = {
        programId: PROGRAM_ID,
        keys: [
          { pubkey: marketplacePDA, isSigner: false, isWritable: false },
          { pubkey: presaleConfigPDA, isSigner: false, isWritable: true },
          { pubkey: marketplace?.admin || publicKey, isSigner: false, isWritable: true },
          { pubkey: publicKey, isSigner: true, isWritable: true },
          { pubkey: nftMint.publicKey, isSigner: true, isWritable: true },
          { pubkey: buyerTokenAccount, isSigner: false, isWritable: true },
          { pubkey: metadataPDA[0], isSigner: false, isWritable: true },
          { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
          { pubkey: ASSOCIATED_TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
          { pubkey: new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s'), isSigner: false, isWritable: false },
          { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
          { pubkey: SYSVAR_RENT_PUBKEY, isSigner: false, isWritable: false },
        ],
        data: Buffer.from([201, 197, 156, 166, 208, 236, 41, 144]), // mint_presale_nft discriminator from IDL
      };

      const transaction = new Transaction().add(mintPresaleInstruction);
      const { blockhash } = await connection.getLatestBlockhash();
      transaction.recentBlockhash = blockhash;
      transaction.feePayer = publicKey;

      // Sign with both wallet and mint keypair
      transaction.partialSign(nftMint);
      const signedTx = await signTransaction(transaction);
      
      const signature = await connection.sendRawTransaction(signedTx.serialize());
      await connection.confirmTransaction(signature, 'confirmed');
      
      console.log('✅ Access Pass minted successfully!');
      setStatus('✅ Access Pass minted! Checking access...');
      
      // Save mint info to localStorage
      localStorage.setItem(`presale_nft_${nftMint.publicKey.toString()}`, JSON.stringify({
        name: 'GameFi Access Pass',
        symbol: 'GFAP',
        mint: nftMint.publicKey.toString(),
        timestamp: Date.now()
      }));
      
      // Recheck access after short delay
      setTimeout(() => {
        checkAccessNFT();
        fetchPresaleConfig();
      }, 2000);
      
    } catch (error: any) {
      console.error('❌ Error minting presale NFT:', error);
      setStatus(`❌ Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

     const isAdmin = marketplace && publicKey && marketplace.admin.equals(publicKey);
   
   // Debug admin status
   useEffect(() => {
     if (marketplace && publicKey) {
       console.log('🔐 Admin check:');
       console.log('👑 Marketplace admin:', marketplace.admin.toString());
       console.log('👤 Current user:', publicKey.toString());
       console.log('✅ Is admin?', isAdmin);
     }
   }, [marketplace, publicKey, isAdmin]);

  return (
    <div className="nft-marketplace">
      <div className="marketplace-header">
        <h1>🎮 NFT Minting Marketplace</h1>
        <div className="status-bar">
          {status && <div className="status">{status}</div>}
        </div>
      </div>

      <div className="tab-navigation">
        {isAdmin && (
          <button
            className={`tab-button ${activeTab === 'admin' ? 'active' : ''}`}
            onClick={() => setActiveTab('admin')}
          >
            👑 Admin Panel
          </button>
        )}
        {hasAccessNFT === false && (
          <button
            className={`tab-button ${activeTab === 'presale' ? 'active' : ''}`}
            onClick={() => setActiveTab('presale')}
          >
            🎫 Get Access Pass
          </button>
        )}
        {hasAccessNFT === true && (
          <>
            <button
              className={`tab-button ${activeTab === 'marketplace' ? 'active' : ''}`}
              onClick={() => setActiveTab('marketplace')}
            >
              🛍️ Marketplace
            </button>
            <button
              className={`tab-button ${activeTab === 'my-nfts' ? 'active' : ''}`}
              onClick={() => setActiveTab('my-nfts')}
            >
              🖼️ My NFTs
            </button>
          </>
        )}
      </div>

      <div className="tab-content">
        {activeTab === 'admin' && isAdmin && (
          <div className="admin-panel">
            <h2>👑 Admin Panel</h2>
            
            {!marketplace && (
              <div className="marketplace-setup">
                <h3>Initialize Marketplace</h3>
                <button
                  onClick={initializeMarketplace}
                  disabled={loading || !connected}
                  className="action-button primary"
                >
                  {loading ? '⏳ Initializing...' : '🚀 Initialize Marketplace'}
                </button>
              </div>
            )}

            {marketplace && (
              <div className="template-creation">
                <h3>Create NFT Template</h3>
                <div className="form-group">
                  <input
                    type="text"
                    placeholder="NFT Name (e.g., Epic Sword)"
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="Symbol (e.g., SWORD)"
                    value={templateSymbol}
                    onChange={(e) => setTemplateSymbol(e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="Metadata URI"
                    value={templateUri}
                    onChange={(e) => setTemplateUri(e.target.value)}
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Price (SOL)"
                    value={templatePrice}
                    onChange={(e) => setTemplatePrice(e.target.value)}
                  />
                  <button
                    onClick={createTemplate}
                    disabled={loading || !templateName || !templateSymbol || !templateUri || !templatePrice}
                    className="action-button primary"
                  >
                                         {loading ? '⏳ Creating...' : '🎨 Create Template'}
                   </button>
                   
                   <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                     <button
                                             onClick={() => {
                        const timestamp = Date.now();
                        setTemplateName(`Epic Sword ${timestamp}`);
                        setTemplateSymbol('SWORD');
                        setTemplateUri('data:application/json,{"name":"Epic Sword","symbol":"SWORD","description":"A legendary sword forged by ancient blacksmiths","image":"https://i.imgur.com/xyz.png","attributes":[{"trait_type":"Rarity","value":"Epic"},{"trait_type":"Damage","value":95}]}');
                        setTemplatePrice('0.1');
                      }}
                       className="action-button"
                       style={{ background: '#6b7280' }}
                     >
                       🗡️ Epic Sword
                     </button>
                     
                     <button
                       onClick={() => {
                         const timestamp = Date.now();
                         setTemplateName(`Magic Staff ${timestamp}`);
                         setTemplateSymbol('STAFF');
                         setTemplateUri('https://metadata.degods.com/g/4652.json');
                         setTemplatePrice('0.2');
                       }}
                       className="action-button"
                       style={{ background: '#7c3aed' }}
                     >
                       🪄 Magic Staff
                     </button>
                     
                     <button
                                             onClick={() => {
                        const timestamp = Date.now();
                        setTemplateName(`Dragon Shield ${timestamp}`);
                        setTemplateSymbol('SHIELD');
                        setTemplateUri('data:application/json,{"name":"Dragon Shield","symbol":"SHIELD","description":"A protective shield imbued with dragon magic","image":"https://i.imgur.com/abc.png","attributes":[{"trait_type":"Rarity","value":"Legendary"},{"trait_type":"Defense","value":100}]}');
                        setTemplatePrice('0.15');
                      }}
                       className="action-button"
                       style={{ background: '#dc2626' }}
                     >
                       🛡️ Dragon Shield
                     </button>
                   </div>
                 </div>

                 {/* Template Management Section */}
                 <div className="template-management" style={{ marginTop: '30px' }}>
                   <h3>📋 Manage Templates</h3>
                   <button onClick={fetchTemplates} className="action-button" style={{ background: '#10b981', marginBottom: '20px' }}>
                     🔄 Refresh Templates
                   </button>
                   
                   {templates.length === 0 ? (
                     <p>No templates found. Create your first template above!</p>
                   ) : (
                     <div className="admin-templates-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px' }}>
                       {templates.map((template, index) => {
                         const isCurrentUserAdmin = publicKey && template.admin.equals(publicKey);
                         
                         return (
                           <div key={index} className={`admin-template-card ${template.isActive ? 'active' : 'inactive'}`} style={{
                             border: template.isActive ? '3px solid #10b981' : '3px solid #ef4444',
                             borderRadius: '12px',
                             padding: '20px',
                             background: template.isActive ? '#f0fff4' : '#fef2f2'
                           }}>
                             <div className="template-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                               <h4 style={{ margin: 0, fontSize: '1.2rem' }}>{template.name}</h4>
                               <span className={`status-badge ${template.isActive ? 'active' : 'inactive'}`} style={{
                                 padding: '4px 12px',
                                 borderRadius: '20px',
                                 fontSize: '12px',
                                 fontWeight: 'bold',
                                 background: template.isActive ? '#10b981' : '#ef4444',
                                 color: 'white'
                               }}>
                                 {template.isActive ? '🟢 Active' : '🔴 Inactive'}
                               </span>
                             </div>
                             
                             <div className="template-info" style={{ marginBottom: '15px' }}>
                               <p><strong>Symbol:</strong> {template.symbol}</p>
                               <p><strong>Price:</strong> {(template.price / LAMPORTS_PER_SOL).toFixed(3)} SOL</p>
                               <p><strong>Minted:</strong> {template.mintedCount}</p>
                               <p><strong>Admin:</strong> {template.admin.toString().slice(0, 8)}...</p>
                             </div>

                             {template.metadata?.image && !imageErrors.has(`admin-template-${index}`) ? (
                               <img 
                                 src={template.metadata.image} 
                                 alt={template.metadata.name || template.name}
                                 style={{
                                   width: '100%',
                                   height: '150px',
                                   objectFit: 'cover',
                                   borderRadius: '8px',
                                   marginBottom: '15px'
                                 }}
                                 onError={() => {
                                   console.warn('❌ Failed to load admin template image:', template.metadata?.image);
                                   setImageErrors(prev => new Set(prev).add(`admin-template-${index}`));
                                 }}
                               />
                             ) : (
                               <div style={{
                                 width: '100%',
                                 height: '150px',
                                 background: '#e2e8f0',
                                 borderRadius: '8px',
                                 display: 'flex',
                                 alignItems: 'center',
                                 justifyContent: 'center',
                                 fontSize: '3rem',
                                 marginBottom: '15px'
                               }}>🖼️</div>
                             )}

                             {isCurrentUserAdmin ? (
                               <div className="template-actions">
                                 <button
                                   onClick={() => toggleTemplate(template.name, template.isActive)}
                                   disabled={loading}
                                   style={{
                                     width: '100%',
                                     padding: '12px',
                                     border: 'none',
                                     borderRadius: '8px',
                                     fontWeight: 'bold',
                                     fontSize: '14px',
                                     cursor: loading ? 'not-allowed' : 'pointer',
                                     background: template.isActive ? '#ef4444' : '#10b981',
                                     color: 'white',
                                     transition: 'all 0.2s ease'
                                   }}
                                 >
                                   {loading ? '⏳ Processing...' : template.isActive ? '🔴 Deactivate' : '🟢 Activate'}
                                 </button>
                               </div>
                             ) : (
                               <p style={{ textAlign: 'center', color: '#6b7280', fontStyle: 'italic' }}>
                                 ⚠️ You are not the admin of this template
                               </p>
                             )}
                           </div>
                         );
                       })}
                     </div>
                   )}
                 </div>
               </div>
             )}
          </div>
        )}

        {/* Presale Tab */}
        {activeTab === 'presale' && (
          <div className="presale-section">
            <div className="presale-header">
              <h2>🎫 GameFi Access Pass</h2>
              <p>Purchase an Access Pass to unlock the exclusive NFT marketplace!</p>
            </div>

            {hasAccessNFT === null && (
              <div className="loading-section">
                <h3>🔍 Checking access...</h3>
                <p>Please wait while we verify your wallet...</p>
              </div>
            )}

            {hasAccessNFT === false && (
              <>
                {!presaleConfig && isAdmin && (
                  <div className="presale-setup">
                    <h3>⚙️ Initialize Presale</h3>
                    <p>As an admin, you need to initialize the presale first.</p>
                    <button
                      onClick={initializePresale}
                      disabled={loading}
                      className="action-button primary"
                      style={{ background: '#8b5cf6', marginBottom: '20px' }}
                    >
                      {loading ? '⏳ Initializing...' : '🎯 Initialize Presale'}
                    </button>
                  </div>
                )}

                {presaleConfig && (
                  <div className="presale-mint">
                    <div className="access-pass-card">
                      <div className="nft-card-header">
                        <h3>🎮 GameFi Access Pass</h3>
                        <span className="nft-symbol">GFAP</span>
                      </div>
                      
                      <div className="access-pass-image">
                        <div style={{
                          width: '200px',
                          height: '200px',
                          background: 'linear-gradient(45deg, #8b5cf6, #3b82f6)',
                          borderRadius: '15px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '4rem',
                          margin: '0 auto 20px'
                        }}>
                          🎫
                        </div>
                      </div>

                      <div className="access-pass-details">
                        <div className="detail-row">
                          <span>Price:</span>
                          <span>{(presaleConfig.price / LAMPORTS_PER_SOL).toFixed(3)} SOL</span>
                        </div>
                        <div className="detail-row">
                          <span>Minted:</span>
                          <span>{presaleConfig.totalMinted} / {presaleConfig.maxSupply}</span>
                        </div>
                        <div className="detail-row">
                          <span>Status:</span>
                          <span className={presaleConfig.isActive ? 'status-active' : 'status-inactive'}>
                            {presaleConfig.isActive ? '🟢 Active' : '🔴 Inactive'}
                          </span>
                        </div>
                      </div>

                      <div className="access-pass-benefits">
                        <h4>🌟 Benefits</h4>
                        <ul>
                          <li>✅ Access to exclusive NFT marketplace</li>
                          <li>✅ Mint limited edition NFTs</li>
                          <li>✅ Early access to new drops</li>
                          <li>✅ Community privileges</li>
                        </ul>
                      </div>

                      <button
                        onClick={mintPresaleNFT}
                        disabled={loading || !presaleConfig.isActive || presaleConfig.totalMinted >= presaleConfig.maxSupply}
                        className="action-button primary"
                        style={{
                          background: presaleConfig.isActive ? '#8b5cf6' : '#6b7280',
                          width: '100%',
                          padding: '15px',
                          fontSize: '16px',
                          fontWeight: 'bold'
                        }}
                      >
                        {loading ? '⏳ Minting...' : 
                         !presaleConfig.isActive ? '🔒 Presale Inactive' :
                         presaleConfig.totalMinted >= presaleConfig.maxSupply ? '⏸️ Sold Out' :
                         `🎫 Mint Access Pass (${(presaleConfig.price / LAMPORTS_PER_SOL).toFixed(3)} SOL)`}
                      </button>
                    </div>
                  </div>
                )}

                {!presaleConfig && !isAdmin && (
                  <div className="presale-waiting">
                    <h3>⏳ Presale Not Available</h3>
                    <p>The presale has not been initialized yet. Please wait for an admin to set it up.</p>
                  </div>
                )}
              </>
            )}

            {hasAccessNFT === true && (
              <div className="access-granted">
                <h3>✅ Access Granted!</h3>
                <p>You already have an Access Pass. Welcome to the marketplace!</p>
                <button
                  onClick={() => setActiveTab('marketplace')}
                  className="action-button primary"
                  style={{ background: '#10b981' }}
                >
                  🛍️ Enter Marketplace
                </button>
              </div>
            )}
          </div>
        )}

                 {activeTab === 'marketplace' && hasAccessNFT === true && (
           <div className="marketplace-grid">
             <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
               <h2>🛍️ Available NFTs</h2>
               <button
                 onClick={fetchTemplates}
                 className="action-button"
                 style={{ background: '#10b981', padding: '8px 16px' }}
                 disabled={loading}
               >
                 {loading ? '⏳ Loading...' : '🔄 Refresh'}
               </button>
             </div>
            {templates.length === 0 ? (
              <div className="empty-state">
                <p>🎨 No NFT templates available yet</p>
                {isAdmin && <p>Create some templates in the Admin Panel!</p>}
              </div>
            ) : (
              <div className="nft-grid">
                                 {templates.filter(template => template.isActive).map((template, index) => (
                   <div key={index} className="nft-card">
                     <div className="nft-image">
                       {template.metadata?.image && !imageErrors.has(`template-${index}`) ? (
                         <img 
                           src={template.metadata.image} 
                           alt={template.metadata.name || template.name}
                           onError={() => {
                             console.warn('❌ Failed to load template image:', template.metadata?.image);
                             setImageErrors(prev => new Set(prev).add(`template-${index}`));
                           }}
                         />
                       ) : (
                         <div className="placeholder-image">🖼️</div>
                       )}
                     </div>
                                         <div className="nft-details">
                       <h3>{template.metadata?.name || template.name}</h3>
                       <p className="symbol">{template.metadata?.symbol || template.symbol}</p>
                       {template.metadata?.description && (
                         <p className="description" style={{ fontSize: '13px', color: '#6b7280', margin: '8px 0' }}>
                           {template.metadata.description.slice(0, 60)}
                           {template.metadata.description.length > 60 ? '...' : ''}
                         </p>
                       )}
                       <p className="minted">Minted: {template.mintedCount}</p>
                      <div className="price-section">
                        <div className="price">{template.price / LAMPORTS_PER_SOL} SOL</div>
                        <button
                          onClick={() => mintNFT(template.name, template.price)}
                          disabled={loading || !connected}
                          className="action-button primary"
                        >
                          {loading ? '⏳ Minting...' : '⚡ Mint NFT'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

                 {activeTab === 'my-nfts' && hasAccessNFT === true && (
           <div className="my-nfts">
             <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
               <h2>🖼️ My NFTs</h2>
               <button
                 onClick={fetchUserNFTs}
                 className="action-button"
                 style={{ background: '#10b981', padding: '8px 16px' }}
                 disabled={loading}
               >
                 {loading ? '⏳ Loading...' : '🔄 Refresh'}
               </button>
             </div>
            {userNFTs.length === 0 ? (
              <div className="empty-state">
                <p>🎭 No NFTs in your collection yet</p>
                <p>Visit the marketplace to mint some!</p>
              </div>
            ) : (
              <div className="nft-grid">
                                 {userNFTs.map((nft, index) => {
                   // Generate a unique color based on template name
                   const templateColors = {
                     'Epic Sword': '#ef4444',     // Red
                     'Magic Staff': '#8b5cf6',    // Purple  
                     'Dragon Shield': '#f59e0b',  // Amber
                     'CANON TOWER': '#10b981',    // Emerald
                   };
                   
                   // Find color by checking if template name contains any key
                   const borderColor = Object.entries(templateColors).find(([key]) => 
                     nft.templateName.includes(key.split(' ')[0]) || nft.templateName.includes(key)
                   )?.[1] || '#6b7280'; // Default gray
                   
                   return (
                   <div 
                     key={index} 
                     className="nft-card clickable-card"
                     style={{ borderColor, borderWidth: '3px' }}
                     onClick={() => navigate(`/nft/${nft.mint.toString()}`)}
                     title="Click to view details"
                   >
                     <div className="nft-image">
                       {nft.metadata?.image && !imageErrors.has(`nft-${index}`) ? (
                         <img 
                           src={nft.metadata.image} 
                           alt={nft.metadata.name || 'NFT'}
                           onError={() => {
                             console.warn('❌ Failed to load NFT image:', nft.metadata?.image);
                             setImageErrors(prev => new Set(prev).add(`nft-${index}`));
                           }}
                         />
                       ) : (
                         <div className="placeholder-image">🎭</div>
                       )}
                     </div>
                     <div className="nft-details">
                       <h3>{nft.metadata?.name || 'Unknown NFT'}</h3>
                       <p className="symbol">{nft.metadata?.symbol}</p>
                       <div 
                         style={{ 
                           fontSize: '11px', 
                           color: borderColor, 
                           fontWeight: 'bold',
                           background: `${borderColor}20`,
                           padding: '2px 8px',
                           borderRadius: '12px',
                           display: 'inline-block',
                           marginBottom: '8px'
                         }}
                       >
                         📦 {nft.templateName.length > 20 ? 
                           nft.templateName.substring(0, 20) + '...' : 
                           nft.templateName
                         }
                       </div>
                       {nft.metadata?.description && (
                         <p className="description" style={{ fontSize: '13px', color: '#6b7280', margin: '8px 0' }}>
                           {nft.metadata.description.slice(0, 50)}
                           {nft.metadata.description.length > 50 ? '...' : ''}
                         </p>
                       )}
                       {nft.metadata?.attributes && nft.metadata.attributes.length > 0 && (
                         <div className="attributes" style={{ fontSize: '12px', marginTop: '8px' }}>
                           <strong>Attributes:</strong>
                           <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '4px' }}>
                             {nft.metadata.attributes.slice(0, 3).map((attr, i) => (
                               <span 
                                 key={i} 
                                 style={{ 
                                   background: '#f3f4f6', 
                                   padding: '2px 6px', 
                                   borderRadius: '4px',
                                   fontSize: '11px'
                                 }}
                               >
                                 {attr.trait_type}: {attr.value}
                               </span>
                             ))}
                             {nft.metadata.attributes.length > 3 && (
                               <span style={{ color: '#6b7280', fontSize: '11px' }}>
                                 +{nft.metadata.attributes.length - 3} more
                               </span>
                             )}
                           </div>
                         </div>
                       )}
                       <p className="mint" style={{ fontSize: '12px', color: '#6b7280', marginTop: '8px' }}>
                         Mint: {nft.mint.toString().slice(0, 8)}...
                       </p>
                       <p className="amount">Amount: {nft.amount}</p>
                       
                       <div className="nft-card-actions" style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #e2e8f0' }}>
                         <button 
                           className="action-button"
                           style={{ 
                             width: '100%', 
                             padding: '8px 16px', 
                             fontSize: '14px',
                             background: '#4299e1',
                             color: 'white',
                             border: 'none',
                             borderRadius: '6px'
                           }}
                           onClick={(e) => {
                             e.stopPropagation(); // Prevent card click
                             navigate(`/nft/${nft.mint.toString()}`);
                           }}
                         >
                           🔍 View Details
                         </button>
                       </div>
                     </div>
                   </div>
                   );
                 })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default NFTMarketplace; 