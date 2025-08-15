import React, { useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { Keypair, SystemProgram, Transaction } from '@solana/web3.js';
import {
  TOKEN_PROGRAM_ID,
  MINT_SIZE,
  getMinimumBalanceForRentExemptMint,
  createInitializeMintInstruction,
  createAssociatedTokenAccountInstruction,
  createMintToInstruction,
  getAssociatedTokenAddress,
} from '@solana/spl-token';

const CreateToken: React.FC = () => {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  
  const [tokenName, setTokenName] = useState('MyGameToken');
  const [tokenSymbol, setTokenSymbol] = useState('MGT');
  const [decimals, setDecimals] = useState('6');
  const [initialSupply, setInitialSupply] = useState('1000000');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const [createdMint, setCreatedMint] = useState<string>('');

  const createToken = async () => {
    if (!publicKey || !sendTransaction) return;

    setLoading(true);
    setStatus('Creating token...');

    try {
      // Generate a new keypair for the mint
      const mintKeypair = Keypair.generate();
      
      // Get the minimum lamports for rent exemption
      const lamports = await getMinimumBalanceForRentExemptMint(connection);
      
      // Get associated token account address
      const associatedTokenAccount = await getAssociatedTokenAddress(
        mintKeypair.publicKey,
        publicKey
      );

      // Create transaction
      const transaction = new Transaction().add(
        // Create mint account
        SystemProgram.createAccount({
          fromPubkey: publicKey,
          newAccountPubkey: mintKeypair.publicKey,
          space: MINT_SIZE,
          lamports,
          programId: TOKEN_PROGRAM_ID,
        }),
        // Initialize mint
        createInitializeMintInstruction(
          mintKeypair.publicKey,
          parseInt(decimals),
          publicKey, // mint authority
          publicKey  // freeze authority
        ),
        // Create associated token account
        createAssociatedTokenAccountInstruction(
          publicKey,
          associatedTokenAccount,
          publicKey,
          mintKeypair.publicKey
        ),
        // Mint initial supply
        createMintToInstruction(
          mintKeypair.publicKey,
          associatedTokenAccount,
          publicKey,
          BigInt(parseInt(initialSupply) * Math.pow(10, parseInt(decimals)))
        )
      );

      // Send transaction
      const signature = await sendTransaction(transaction, connection, {
        signers: [mintKeypair]
      });

      await connection.confirmTransaction(signature, 'confirmed');

      setCreatedMint(mintKeypair.publicKey.toString());
      setStatus(`Token created successfully! Mint: ${mintKeypair.publicKey.toString()}`);
    } catch (error) {
      console.error('Error creating token:', error);
      setStatus(`Error: ${error}`);
    } finally {
      setLoading(false);
    }
  };

  if (!publicKey) {
    return (
      <div className="section">
        <h2>Create Your Payment Token</h2>
        <p>Please connect your wallet to create a token</p>
      </div>
    );
  }

  return (
    <div className="section">
      <h2>Create Your Payment Token</h2>
      <p>Create a custom SPL token to use as payment currency in your NFT marketplace</p>
      
      <div className="form-group">
        <label>Token Name:</label>
        <input
          type="text"
          value={tokenName}
          onChange={(e) => setTokenName(e.target.value)}
          placeholder="My Game Token"
        />
      </div>
      
      <div className="form-group">
        <label>Token Symbol:</label>
        <input
          type="text"
          value={tokenSymbol}
          onChange={(e) => setTokenSymbol(e.target.value)}
          placeholder="MGT"
        />
      </div>
      
      <div className="form-group">
        <label>Decimals:</label>
        <input
          type="number"
          value={decimals}
          onChange={(e) => setDecimals(e.target.value)}
          placeholder="6"
          min="0"
          max="9"
        />
      </div>
      
      <div className="form-group">
        <label>Initial Supply (whole tokens):</label>
        <input
          type="number"
          value={initialSupply}
          onChange={(e) => setInitialSupply(e.target.value)}
          placeholder="1000000"
        />
      </div>
      
      <button onClick={createToken} disabled={loading}>
        {loading ? 'Creating...' : 'Create Token'}
      </button>
      
      {status && (
        <div className="status-bar" style={{ marginTop: '16px' }}>
          <p>{status}</p>
        </div>
      )}
      
      {createdMint && (
        <div className="marketplace-info" style={{ marginTop: '16px' }}>
          <p><strong>Mint Address:</strong> {createdMint}</p>
          <p><small>Copy this address to use as Payment Token Mint in marketplace initialization</small></p>
        </div>
      )}
      
      <div style={{ marginTop: '20px', fontSize: '14px', color: '#666', textAlign: 'left' }}>
        <h4>What this does:</h4>
        <ul>
          <li>Creates a new SPL token mint</li>
          <li>Mints initial supply to your wallet</li>
          <li>You become the mint authority</li>
          <li>Use the mint address in marketplace initialization</li>
          <li>Buyers will need this token to purchase NFTs</li>
        </ul>
      </div>
    </div>
  );
};

export default CreateToken; 