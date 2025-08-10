use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer, MintTo};

declare_id!("REWARD_PROGRAM_ID_HERE");

#[program]
pub mod gamefi_reward {
    use super::*;

    pub fn claim_building_reward(ctx: Context<ClaimBuildingReward>) -> Result<()> {
        // skeleton: verify owner & building, then transfer tokens from reward vault to owner
        Ok(())
    }

    pub fn distribute_match_reward(ctx: Context<DistributeMatchReward>, amount: u64) -> Result<()> {
        // skeleton: distribute SPL tokens to winner and fee receiver
        Ok(())
    }
}

#[derive(Accounts)]
pub struct ClaimBuildingReward<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    /// CHECK: building mint/account
    pub building_mint: UncheckedAccount<'info>,
    #[account(mut)]
    pub reward_vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct DistributeMatchReward<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut)]
    pub winner_token_account: Account<'info, TokenAccount>,
    #[account(mut)]
    pub fee_receiver: UncheckedAccount<'info>,
    pub token_program: Program<'info, Token>,
}
