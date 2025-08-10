# GameFi Anchor Skeletons

Bu paket, GameFi projen için 4 adet **Anchor** program iskeleti içerir:

- marketplace/         -> NFT template & buy-on-purchase skeleton
- matchmaking/        -> Match init/join/commit/settle skeleton
- reward_transfer/    -> Claim & distribute reward skeleton
- staking/            -> Stake/unstake skeleton


## Not: Bu iskeletler *tam* çalışan prod kodu değildir.
Ama Anchor CLI kullanarak projeyi organize etmek ve her modülü geliştirmek için sağlam bir başlangıç sağlar.


## Gereksinimler
- Rust (stable)
- Solana CLI
- Anchor (anchor-cli)
- NodeJS + npm (test/scripts için gerekebilir)


## Hızlı başlangıç (localnet)

1. Solana localnet başlat
   ```bash
   solana-test-validator --reset
   ```

2. Anchor kurulum (eğer yüklü değilse)
   ```bash
   cargo install --git https://github.com/coral-xyz/anchor anchor-cli --locked
   ```

3. Program ID'leri güncelle
   Her `Anchor.toml` ve `src/lib.rs` içinde `PROGRAM_ID_HERE` yerlerini kendi program id'lerin ile değiştir.
   Örnek olarak localnet için `anchor keys generate` ile id oluşturup koyabilirsin.

4. Her program için ayrı terminalde build
   ```bash
   cd marketplace
   anchor build
   ```
   Eğer hata verirse dependency versiyonlarını `Cargo.toml` ile eşleştir veya kendi toolchain'ini kullan.

5. Test ve geliştirme
   - Marketplace: `buy_from_marketplace` fonksiyonuna önce `add_template` sonra `buy_from_marketplace` çağır.
   - Matchmaking: `init_match`, `join_match`, `commit_board`, `settle_match` sırayı takip et.


## Nasıl ilerlemeli?
- Metaplex metadata CPI (token metadata) ekle: NFT mint için `mpl-token-metadata` CPI kullan.
- Ödeme transferleri için `system_instruction::transfer` veya SPL token transferi ile güvenli transfer uygula.
- Off-chain game server: sonuçları imzala ve `settle_match` çağırırken imzaları doğrula.

Eğer istersen bu zip içinden belirli bir modülün tam çalışan örneğini (minting + CPI + test) yazayım.
