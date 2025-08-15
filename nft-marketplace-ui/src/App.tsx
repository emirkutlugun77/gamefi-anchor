import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { ConnectionProvider, WalletProvider } from '@solana/wallet-adapter-react';
import { WalletAdapterNetwork } from '@solana/wallet-adapter-base';
import { 
  PhantomWalletAdapter,
} from '@solana/wallet-adapter-phantom';
import { SolflareWalletAdapter } from '@solana/wallet-adapter-solflare';
import {
  WalletModalProvider,
  WalletMultiButton,
  WalletDisconnectButton
} from '@solana/wallet-adapter-react-ui';
import { clusterApiUrl } from '@solana/web3.js';
import { useMemo } from 'react';
import './App.css';
import '@solana/wallet-adapter-react-ui/styles.css';
import NFTMarketplace from './components/NFTMarketplace';
import NFTDetail from './components/NFTDetail';
import CreateToken from './components/CreateToken';
import WalletButton from './components/WalletButton';

function App() {
  // Use devnet for development
  const network = WalletAdapterNetwork.Devnet;
  const endpoint = useMemo(() => clusterApiUrl(network), [network]);

  const wallets = useMemo(
    () => [
      new PhantomWalletAdapter(),
      new SolflareWalletAdapter(),
    ],
    []
  );

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect={false}>
        <WalletModalProvider>
          <Router>
    <div className="App">
      <header className="App-header">
                <div className="wallet-container">
                  <h1>🖼️ NFT Marketplace</h1>
                  <WalletButton />
                </div>
      </header>
              <main className="App-main">
                <Routes>
                  <Route path="/" element={<NFTMarketplace />} />
                  <Route path="/nft/:mintAddress" element={<NFTDetail />} />
                </Routes>
              </main>
    </div>
          </Router>
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}

export default App;
