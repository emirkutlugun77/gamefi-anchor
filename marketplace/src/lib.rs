use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Mint};

declare_id!("MARKETPLACE_PROGRAM_ID_HERE");

#[program]
pub mod gamefi_marketplace {
    use super::*;

    pub fn initialize_marketplace(ctx: Context<InitializeMarketplace>, fee_bps: u16) -> Result<()> {
        let state = &mut ctx.accounts.marketplace_state;
        state.admin = *ctx.accounts.admin.key;
        state.fee_receiver = *ctx.accounts.fee_receiver.key;
        state.fee_bps = fee_bps;
        state.template_count = 0;
        state.bump = *ctx.bumps.get("marketplace_state").unwrap();
        Ok(())
    }

    pub fn add_template(ctx: Context<AddTemplate>, template_id: u64, metadata_uri: String, price: u64) -> Result<()> {
        let tmpl = &mut ctx.accounts.template;
        tmpl.template_id = template_id;
        tmpl.metadata_uri = metadata_uri;
        tmpl.price = price;
        tmpl.creator = *ctx.accounts.creator.key;
        tmpl.bump = *ctx.bumps.get("template").unwrap();
        Ok(())
    }

    pub fn buy_from_marketplace(ctx: Context<BuyFromMarketplace>) -> Result<()> {
        // Skeleton: payment handling + minting via CPI to token program / metaplex should be implemented here.
        emit!(PurchaseEvent { buyer: *ctx.accounts.buyer.key, template_id: ctx.accounts.template.template_id, price: ctx.accounts.template.price });
        Ok(())
    }
}

// Accounts
#[account]
pub struct MarketplaceState {
    pub admin: Pubkey,
    pub fee_receiver: Pubkey,
    pub fee_bps: u16,
    pub template_count: u64,
    pub bump: u8,
}

#[account]
pub struct Template {
    pub template_id: u64,
    pub creator: Pubkey,
    pub metadata_uri: String,
    pub price: u64,
    pub bump: u8,
}

// Contexts
#[derive(Accounts)]
pub struct InitializeMarketplace<'info> {
    #[account(init, payer = admin, space = 8 + 32 + 32 + 2 + 8 + 1, seeds = [b"marketplace"], bump)]
    pub marketplace_state: Account<'info, MarketplaceState>,
    #[account(mut)]
    pub admin: Signer<'info>,
    /// CHECK: arbitrary account
    pub fee_receiver: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct AddTemplate<'info> {
    #[account(mut, seeds = [b"marketplace"], bump = marketplace_state.bump)]
    pub marketplace_state: Account<'info, MarketplaceState>,
    #[account(init, payer = creator, space = 8 + 8 + 32 + (4 + 200) + 8 + 1, seeds = [b"template", &template_id.to_le_bytes()], bump)]
    pub template: Account<'info, Template>,
    #[account(mut)]
    pub creator: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct BuyFromMarketplace<'info> {
    #[account(mut, seeds = [b"marketplace"], bump = marketplace_state.bump)]
    pub marketplace_state: Account<'info, MarketplaceState>,
    #[account(mut, seeds = [b"template", &template.template_id.to_le_bytes()], bump = template.bump)]
    pub template: Account<'info, Template>,
    #[account(mut)]
    pub buyer: Signer<'info>,
    /// CHECK: fee receiver
    #[account(mut)]
    pub fee_receiver: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
    pub token_program: Program<'info, Token>,
    pub rent: Sysvar<'info, Rent>,
}

// Events
#[event]
pub struct PurchaseEvent {
    pub buyer: Pubkey,
    pub template_id: u64,
    pub price: u64,
}
