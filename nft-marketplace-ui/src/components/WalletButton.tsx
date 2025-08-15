import React from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { WalletReadyState } from '@solana/wallet-adapter-base';
import './WalletButton.css';

const WalletButton: React.FC = () => {
  const { wallets, select, connect, connected, connecting, publicKey, disconnect } = useWallet();

  const handleWalletSelect = async (walletName: any) => {
    try {
      select(walletName as any);
      await connect();
    } catch (error) {
      console.error('Wallet connection failed:', error);
    }
  };

  if (connected && publicKey) {
    return (
      <div className="wallet-connected">
        <span className="wallet-address">
          {publicKey.toString().slice(0, 4)}...{publicKey.toString().slice(-4)}
        </span>
        <button onClick={disconnect} className="disconnect-btn">
          Disconnect
        </button>
      </div>
    );
  }

  if (connecting) {
    return <button disabled>Connecting...</button>;
  }

  return (
    <div className="wallet-selection">
      <div className="wallet-options">
        {wallets
          .filter((wallet) => wallet.readyState === WalletReadyState.Installed)
          .map((wallet) => (
            <button
              key={wallet.adapter.name}
              onClick={() => handleWalletSelect(wallet.adapter.name)}
              className="wallet-option"
            >
              <img src={wallet.adapter.icon} alt={wallet.adapter.name} width={24} height={24} />
              {wallet.adapter.name}
            </button>
          ))}
      </div>
      
      {wallets.filter((wallet) => wallet.readyState === WalletReadyState.Installed).length === 0 && (
        <div className="no-wallets">
          <p>No Solana wallets detected!</p>
          <p>Please install Phantom wallet:</p>
          <a 
            href="https://phantom.app/" 
            target="_blank" 
            rel="noopener noreferrer"
            className="install-link"
          >
            Install Phantom
          </a>
        </div>
      )}
    </div>
  );
};

export default WalletButton; 