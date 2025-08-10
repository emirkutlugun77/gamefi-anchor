use anchor_lang::prelude::*;
use anchor_spl::token::{self, TokenAccount, Token};

declare_id!("STAKING_PROGRAM_ID_HERE");

#[program]
pub mod gamefi_staking {
    use super::*;

    pub fn stake_tokens(ctx: Context<StakeTokens>, amount: u64) -> Result<()> {
        // skeleton: transfer tokens to stake vault and update stake account
        Ok(())
    }

    pub fn unstake_tokens(ctx: Context<UnstakeTokens>) -> Result<()> {
        // skeleton: check lockup and transfer tokens back
        Ok(())
    }
}

#[account]
pub struct StakeAccount {
    pub owner: Pubkey,
    pub amount: u64,
    pub lock_until: i64,
    pub bump: u8,
}

#[derive(Accounts)]
pub struct StakeTokens<'info> {
    #[account(mut)]
    pub staker: Signer<'info>,
    #[account(init_if_needed, payer = staker, space = 8 + 32 + 8 + 8 + 1, seeds = [b"stake", staker.key().as_ref()], bump)]
    pub stake_account: Account<'info, StakeAccount>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UnstakeTokens<'info> {
    #[account(mut, seeds = [b"stake", staker.key().as_ref()], bump = stake_account.bump)]
    pub stake_account: Account<'info, StakeAccount>,
    #[account(mut)]
    pub staker: Signer<'info>,
}
