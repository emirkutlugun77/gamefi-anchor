use anchor_lang::prelude::*;
declare_id!("MATCHMAKING_PROGRAM_ID_HERE");

#[program]
pub mod gamefi_matchmaking {
    use super::*;

    pub fn init_match(ctx: Context<InitMatch>, match_id: u64, stake: u64) -> Result<()> {
        let m = &mut ctx.accounts.match_state;
        m.match_id = match_id;
        m.player_a = *ctx.accounts.player_a.key;
        m.player_b = Pubkey::default();
        m.stake = stake;
        m.state = MatchPhase::Waiting;
        m.bump = *ctx.bumps.get("match_state").unwrap();
        Ok(())
    }

    pub fn join_match(ctx: Context<JoinMatch>) -> Result<()> {
        let m = &mut ctx.accounts.match_state;
        require!(m.state == MatchPhase::Waiting, ErrorCode::InvalidPhase);
        m.player_b = *ctx.accounts.player_b.key;
        m.state = MatchPhase::Ready;
        Ok(())
    }

    pub fn commit_board(ctx: Context<CommitBoard>, player: Pubkey, board_hash: [u8;32]) -> Result<()> {
        let m = &mut ctx.accounts.match_state;
        // store commit hashes per player
        if player == m.player_a { m.commit_a = board_hash; }
        else if player == m.player_b { m.commit_b = board_hash; }
        else { return err!(ErrorCode::Unauthorized); }
        Ok(())
    }

    pub fn settle_match(ctx: Context<SettleMatch>, winner: Pubkey, result_hash: [u8;32]) -> Result<()> {
        let m = &mut ctx.accounts.match_state;
        require!(m.state == MatchPhase::Ready, ErrorCode::InvalidPhase);
        m.state = MatchPhase::Settled;
        m.winner = winner;
        Ok(())
    }
}

#[account]
pub struct MatchState {
    pub match_id: u64,
    pub player_a: Pubkey,
    pub player_b: Pubkey,
    pub stake: u64,
    pub state: MatchPhase,
    pub commit_a: [u8;32],
    pub commit_b: [u8;32],
    pub winner: Pubkey,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq, Debug)]
pub enum MatchPhase { Waiting, Ready, Settled }

#[derive(Accounts)]
pub struct InitMatch<'info> {
    #[account(init, payer = player_a, space = 8 + 8 + 32 + 32 + 8 + 1 + (32*2) + 32 + 1, seeds = [b"match", &match_id.to_le_bytes()], bump)]
    pub match_state: Account<'info, MatchState>,
    #[account(mut)]
    pub player_a: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct JoinMatch<'info> {
    #[account(mut, seeds = [b"match", &match_state.match_id.to_le_bytes()], bump = match_state.bump)]
    pub match_state: Account<'info, MatchState>,
    #[account(mut)]
    pub player_b: Signer<'info>,
}

#[derive(Accounts)]
pub struct CommitBoard<'info> {
    #[account(mut, seeds = [b"match", &match_state.match_id.to_le_bytes()], bump = match_state.bump)]
    pub match_state: Account<'info, MatchState>,
    #[account(mut)]
    pub signer: Signer<'info>,
}

#[derive(Accounts)]
pub struct SettleMatch<'info> {
    #[account(mut, seeds = [b"match", &match_state.match_id.to_le_bytes()], bump = match_state.bump)]
    pub match_state: Account<'info, MatchState>,
    /// CHECK: result submitter (server or player)
    pub submitter: UncheckedAccount<'info>,
    #[account(mut)]
    pub payer: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[error_code]
pub enum ErrorCode { InvalidPhase, Unauthorized }
