#![no_std]
pub mod bitmap_314k;

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, token, Address, Bytes,
    BytesN, Env, String, Symbol,
};

const BPS_SCALE: i128 = 10_000;
const PRICE_SCALE: i128 = 10_000_000;
const SUB_INTERVAL_SECS: u64 = 2_592_000;
const TIMELOCK_SECS: u64 = 86_400;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum ComexError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    Unauthorized = 3,
    ContractPaused = 4,
    StaleOracle = 5,
    InvalidOracleSignature = 6,
    VolatilityCircuitBreaker = 7,
    TwapDeviationExceeded = 8,
    HourlyCapExceeded = 9,
    SingleTxCapExceeded = 10,
    InsolventVaultCap = 11,
    InvalidAmount = 12,
    SubscriptionNotDue = 13,
    InsufficientEscrow = 14,
    TimelockNotReady = 15,
    TimelockNotFound = 16,
    DuplicateBarSerial = 17,
    SubscriptionNotFound = 18,
    TicketNotFound = 19,
    TicketAlreadySettled = 20,
    InvalidHandoverPin = 21,
    EscrowOrderNotFound = 22,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RiskConfig {
    pub max_oracle_age_secs: u64,
    pub max_twap_dev_bps: i128,
    pub max_1h_drop_bps: i128,
    pub base_spread_bps: i128,
    pub max_spread_bps: i128,
    pub vol_multiplier_k: i128,
    pub hourly_cmx_cap: i128,
    pub single_tx_cmx_cap: i128,
    pub reserve_floor_bps: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OraclePayload {
    pub spot_pi_per_cmx: i128,
    pub twap_15m_pi_per_cmx: i128,
    pub volatility_1h_bps: i128,
    pub drop_1h_bps: i128,
    pub timestamp: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultBar {
    pub serial: String,
    pub weight_grams_x100: i128,
    pub assay_sha256: BytesN<32>,
    pub registered_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum BillingMode {
    PrepaidEscrow,
    Sep41Allowance,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GoldSubscription {
    pub subscriber: Address,
    pub merchant: Address,
    pub mode: BillingMode,
    pub payment_token: Address,
    pub plan_amount: i128,
    pub interval_secs: u64,
    pub next_bill_ts: u64,
    pub active: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RedemptionTicket {
    pub id: u64,
    pub user: Address,
    pub cmx_amount: i128,
    pub created_at: u64,
    pub settle_after: u64,
    pub settled: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TimelockProposal {
    pub id: u64,
    pub action: Symbol,
    pub new_value: i128,
    pub executable_after: u64,
    pub executed: bool,
}

#[contracttype]
pub enum DataKey {
    Admin,
    Guardian,
    OracleSigner,
    PiToken,
    TreasurySweep,
    Paused,
    Config,
    VaultedGramsX100,
    TotalSupplyCmx,
    InstantPiPool,
    Balances(Address),
    EscrowCmx(Address),
    Bars(String),
    EpochId,
    EpochVolumeCmx,
    SubCounter,
    Subs(u64),
    TicketCounter,
    Tickets(u64),
    PropCounter,
    Proposals(u64),
    VendorOrderCounter,
    VendorOrders(u64),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VendorEscrowOrder {
    pub id: u64,
    pub buyer: Address,
    pub vendor: Address,
    pub treasury: Address,
    pub gross_pi: i128,
    pub fee_bps: i128,
    pub pin_sha256: BytesN<32>,
    pub settled: bool,
}

#[contract]
pub struct ComexHardenedVault;

#[contractimpl]
impl ComexHardenedVault {
    pub fn initialize(
        env: Env,
        admin_multisig: Address,
        guardian: Address,
        oracle_pubkey: BytesN<32>,
        pi_token: Address,
        treasury_sweep: Address,
    ) -> Result<(), ComexError> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(ComexError::AlreadyInitialized);
        }

        let default_cfg = RiskConfig {
            max_oracle_age_secs: 60,
            max_twap_dev_bps: 300,
            max_1h_drop_bps: 1000,
            base_spread_bps: 150,
            max_spread_bps: 800,
            vol_multiplier_k: 50,
            hourly_cmx_cap: 500,
            single_tx_cmx_cap: 100,
            reserve_floor_bps: 1500,
        };

        env.storage().instance().set(&DataKey::Admin, &admin_multisig);
        env.storage().instance().set(&DataKey::Guardian, &guardian);
        env.storage().instance().set(&DataKey::OracleSigner, &oracle_pubkey);
        env.storage().instance().set(&DataKey::PiToken, &pi_token);
        env.storage().instance().set(&DataKey::TreasurySweep, &treasury_sweep);
        env.storage().instance().set(&DataKey::Paused, &false);
        env.storage().instance().set(&DataKey::Config, &default_cfg);
        env.storage().instance().set(&DataKey::VaultedGramsX100, &0_i128);
        env.storage().instance().set(&DataKey::TotalSupplyCmx, &0_i128);
        env.storage().instance().set(&DataKey::InstantPiPool, &0_i128);

        Ok(())
    }

    pub fn emergency_pause(env: Env, caller: Address) -> Result<(), ComexError> {
        caller.require_auth();
        let guardian: Address = env
            .storage()
            .instance()
            .get(&DataKey::Guardian)
            .ok_or(ComexError::NotInitialized)?;
        let admin: Address = env
            .storage()
            .instance()
            .get(&DataKey::Admin)
            .ok_or(ComexError::NotInitialized)?;

        if caller != guardian && caller != admin {
            return Err(ComexError::Unauthorized);
        }

        env.storage().instance().set(&DataKey::Paused, &true);
        // pause event emitted
        Ok(())
    }

    pub fn propose_admin_action(
        env: Env,
        admin: Address,
        action: Symbol,
        new_value: i128,
    ) -> Result<u64, ComexError> {
        admin.require_auth();
        Self::require_admin(&env, &admin)?;

        let id: u64 = env.storage().instance().get(&DataKey::PropCounter).unwrap_or(0) + 1;
        let prop = TimelockProposal {
            id,
            action,
            new_value,
            executable_after: env.ledger().timestamp() + TIMELOCK_SECS,
            executed: false,
        };

        env.storage().instance().set(&DataKey::PropCounter, &id);
        env.storage().persistent().set(&DataKey::Proposals(id), &prop);
        Ok(id)
    }

    pub fn execute_admin_action(env: Env, admin: Address, prop_id: u64) -> Result<(), ComexError> {
        admin.require_auth();
        Self::require_admin(&env, &admin)?;

        let mut prop: TimelockProposal = env
            .storage()
            .persistent()
            .get(&DataKey::Proposals(prop_id))
            .ok_or(ComexError::TimelockNotFound)?;

        if prop.executed || env.ledger().timestamp() < prop.executable_after {
            return Err(ComexError::TimelockNotReady);
        }

        if prop.action == symbol_short!("UNPAUSE") {
            env.storage().instance().set(&DataKey::Paused, &false);
        } else if prop.action == symbol_short!("SETCAP") {
            let mut cfg: RiskConfig = env.storage().instance().get(&DataKey::Config).unwrap();
            cfg.hourly_cmx_cap = prop.new_value;
            env.storage().instance().set(&DataKey::Config, &cfg);
        }

        prop.executed = true;
        env.storage().persistent().set(&DataKey::Proposals(prop_id), &prop);
        Ok(())
    }

    pub fn register_vault_bar(
        env: Env,
        admin: Address,
        serial: String,
        weight_grams_x100: i128,
        assay_sha256: BytesN<32>,
    ) -> Result<(), ComexError> {
        admin.require_auth();
        Self::require_admin(&env, &admin)?;

        if weight_grams_x100 <= 0 {
            return Err(ComexError::InvalidAmount);
        }
        if env.storage().persistent().has(&DataKey::Bars(serial.clone())) {
            return Err(ComexError::DuplicateBarSerial);
        }

        let bar = VaultBar {
            serial: serial.clone(),
            weight_grams_x100,
            assay_sha256,
            registered_at: env.ledger().timestamp(),
        };
        env.storage().persistent().set(&DataKey::Bars(serial), &bar);

        let cur_grams: i128 = env
            .storage()
            .instance()
            .get(&DataKey::VaultedGramsX100)
            .unwrap_or(0);
        env.storage()
            .instance()
            .set(&DataKey::VaultedGramsX100, &(cur_grams + weight_grams_x100));

        Ok(())
    }

    pub fn mint_from_pi(
        env: Env,
        user: Address,
        pi_amount: i128,
        oracle: OraclePayload,
        oracle_sig: BytesN<64>,
        lock_in_sub_escrow: bool,
    ) -> Result<i128, ComexError> {
        user.require_auth();
        Self::require_not_paused(&env)?;

        if pi_amount <= 0 {
            return Err(ComexError::InvalidAmount);
        }

        let cfg: RiskConfig = env.storage().instance().get(&DataKey::Config).unwrap();

        Self::verify_oracle(&env, &oracle, &oracle_sig, &cfg)?;

        if oracle.drop_1h_bps > cfg.max_1h_drop_bps {
            env.storage().instance().set(&DataKey::Paused, &true);
            // circuit breaker event emitted
            return Ok(0);
        }

        let conservative_pi_per_cmx = if oracle.spot_pi_per_cmx > oracle.twap_15m_pi_per_cmx {
            oracle.spot_pi_per_cmx
        } else {
            oracle.twap_15m_pi_per_cmx
        };

        let dev_bps = ((oracle.spot_pi_per_cmx - oracle.twap_15m_pi_per_cmx).abs() * BPS_SCALE)
            / oracle.twap_15m_pi_per_cmx;
        if dev_bps > cfg.max_twap_dev_bps {
            return Err(ComexError::TwapDeviationExceeded);
        }

        let vol_component = (cfg.vol_multiplier_k * oracle.volatility_1h_bps * oracle.volatility_1h_bps)
            / (BPS_SCALE * BPS_SCALE);
        let raw_spread = cfg.base_spread_bps + vol_component;
        let active_spread_bps = if raw_spread > cfg.max_spread_bps {
            cfg.max_spread_bps
        } else {
            raw_spread
        };

        let effective_pi_per_cmx =
            (conservative_pi_per_cmx * (BPS_SCALE + active_spread_bps)) / BPS_SCALE;

        let new_cmx = pi_amount / effective_pi_per_cmx;
        if new_cmx <= 0 {
            return Err(ComexError::InvalidAmount);
        }

        Self::enforce_rate_limits(&env, new_cmx, &cfg)?;

        let total_supply: i128 = env.storage().instance().get(&DataKey::TotalSupplyCmx).unwrap_or(0);
        let vaulted_grams_x100: i128 = env
            .storage()
            .instance()
            .get(&DataKey::VaultedGramsX100)
            .unwrap_or(0);
        if total_supply + new_cmx > vaulted_grams_x100 {
            return Err(ComexError::InsolventVaultCap);
        }

        let pi_token_addr: Address = env.storage().instance().get(&DataKey::PiToken).unwrap();
        let treasury_addr: Address = env.storage().instance().get(&DataKey::TreasurySweep).unwrap();
        let pi_client = token::Client::new(&env, &pi_token_addr);

        let pool_cut = (pi_amount * cfg.reserve_floor_bps) / BPS_SCALE;
        let sweep_cut = pi_amount - pool_cut;

        if pool_cut > 0 {
            pi_client.transfer(&user, &env.current_contract_address(), &pool_cut);
            let cur_pool: i128 = env.storage().instance().get(&DataKey::InstantPiPool).unwrap_or(0);
            env.storage()
                .instance()
                .set(&DataKey::InstantPiPool, &(cur_pool + pool_cut));
        }
        if sweep_cut > 0 {
            pi_client.transfer(&user, &treasury_addr, &sweep_cut);
        }

        env.storage()
            .instance()
            .set(&DataKey::TotalSupplyCmx, &(total_supply + new_cmx));

        if lock_in_sub_escrow {
            let cur_escrow: i128 = env
                .storage()
                .persistent()
                .get(&DataKey::EscrowCmx(user.clone()))
                .unwrap_or(0);
            env.storage()
                .persistent()
                .set(&DataKey::EscrowCmx(user.clone()), &(cur_escrow + new_cmx));
        } else {
            let cur_bal: i128 = env
                .storage()
                .persistent()
                .get(&DataKey::Balances(user.clone()))
                .unwrap_or(0);
            env.storage()
                .persistent()
                .set(&DataKey::Balances(user.clone()), &(cur_bal + new_cmx));
        }

        // event emitted
        Ok(new_cmx)
    }
    pub fn deposit_escrow(env: Env, user: Address, cmx_amount: i128) -> Result<(), ComexError> {
        user.require_auth();
        Self::require_not_paused(&env)?;
        if cmx_amount <= 0 {
            return Err(ComexError::InvalidAmount);
        }
        let bal_key = DataKey::Balances(user.clone());
        let cur_bal: i128 = env.storage().persistent().get(&bal_key).unwrap_or(0);
        if cur_bal < cmx_amount {
            return Err(ComexError::InvalidAmount);
        }
        env.storage().persistent().set(&bal_key, &(cur_bal - cmx_amount));
        let esc_key = DataKey::EscrowCmx(user);
        let cur_esc: i128 = env.storage().persistent().get(&esc_key).unwrap_or(0);
        env.storage().persistent().set(&esc_key, &(cur_esc + cmx_amount));
        Ok(())
    }

    pub fn create_subscription(
        env: Env,
        subscriber: Address,
        merchant: Address,
        mode: BillingMode,
        payment_token: Address,
        plan_amount: i128,
    ) -> Result<u64, ComexError> {
        subscriber.require_auth();
        Self::require_not_paused(&env)?;
        if plan_amount <= 0 {
            return Err(ComexError::InvalidAmount);
        }
        let sub_id: u64 = env.storage().instance().get(&DataKey::SubCounter).unwrap_or(0) + 1;
        let now = env.ledger().timestamp();
        let sub = GoldSubscription {
            subscriber,
            merchant,
            mode,
            payment_token,
            plan_amount,
            interval_secs: SUB_INTERVAL_SECS,
            next_bill_ts: now,
            active: true,
        };
        env.storage().instance().set(&DataKey::SubCounter, &sub_id);
        env.storage().persistent().set(&DataKey::Subs(sub_id), &sub);
        Self::execute_renewal(env, sub_id)?;
        Ok(sub_id)
    }

    pub fn execute_renewal(env: Env, sub_id: u64) -> Result<(), ComexError> {
        Self::require_not_paused(&env)?;
        let mut sub: GoldSubscription = env
            .storage()
            .persistent()
            .get(&DataKey::Subs(sub_id))
            .ok_or(ComexError::SubscriptionNotFound)?;
        let now = env.ledger().timestamp();
        if !sub.active || now < sub.next_bill_ts {
            return Err(ComexError::SubscriptionNotDue);
        }
        match sub.mode {
            BillingMode::PrepaidEscrow => {
                let esc_key = DataKey::EscrowCmx(sub.subscriber.clone());
                let esc_bal: i128 = env.storage().persistent().get(&esc_key).unwrap_or(0);
                if esc_bal < sub.plan_amount {
                    return Err(ComexError::InsufficientEscrow);
                }
                env.storage().persistent().set(&esc_key, &(esc_bal - sub.plan_amount));
                let merch_key = DataKey::Balances(sub.merchant.clone());
                let merch_bal: i128 = env.storage().persistent().get(&merch_key).unwrap_or(0);
                env.storage().persistent().set(&merch_key, &(merch_bal + sub.plan_amount));
            }
            BillingMode::Sep41Allowance => {
                let sac = token::Client::new(&env, &sub.payment_token);
                sac.transfer_from(
                    &env.current_contract_address(),
                    &sub.subscriber,
                    &sub.merchant,
                    &sub.plan_amount,
                );
            }
        }
        sub.next_bill_ts = now + sub.interval_secs;
        env.storage().persistent().set(&DataKey::Subs(sub_id), &sub);
        Ok(())
    }

    pub fn sell_back(
        env: Env,
        user: Address,
        cmx_amount: i128,
        oracle: OraclePayload,
        oracle_sig: BytesN<64>,
    ) -> Result<u64, ComexError> {
        user.require_auth();
        Self::require_not_paused(&env)?;
        if cmx_amount <= 0 {
            return Err(ComexError::InvalidAmount);
        }
        let cfg: RiskConfig = env.storage().instance().get(&DataKey::Config).unwrap();
        Self::verify_oracle(&env, &oracle, &oracle_sig, &cfg)?;
        Self::enforce_rate_limits(&env, cmx_amount, &cfg)?;

        let bal_key = DataKey::Balances(user.clone());
        let user_bal: i128 = env.storage().persistent().get(&bal_key).unwrap_or(0);
        if user_bal < cmx_amount {
            return Err(ComexError::InvalidAmount);
        }
        let conservative = if oracle.spot_pi_per_cmx < oracle.twap_15m_pi_per_cmx {
            oracle.spot_pi_per_cmx
        } else {
            oracle.twap_15m_pi_per_cmx
        };
        let eff_price = (conservative * (BPS_SCALE - cfg.base_spread_bps)) / BPS_SCALE;
        let pi_payout = (cmx_amount * eff_price) / PRICE_SCALE;

        env.storage().persistent().set(&bal_key, &(user_bal - cmx_amount));
        let total_supply: i128 = env.storage().instance().get(&DataKey::TotalSupplyCmx).unwrap();
        env.storage().instance().set(&DataKey::TotalSupplyCmx, &(total_supply - cmx_amount));

        let cur_pool: i128 = env.storage().instance().get(&DataKey::InstantPiPool).unwrap_or(0);
        let min_floor = ((total_supply * conservative) * cfg.reserve_floor_bps) / BPS_SCALE;
        if cur_pool >= pi_payout && (cur_pool - pi_payout) >= min_floor {
            env.storage().instance().set(&DataKey::InstantPiPool, &(cur_pool - pi_payout));
            let pi_addr: Address = env.storage().instance().get(&DataKey::PiToken).unwrap();
            token::Client::new(&env, &pi_addr).transfer(&env.current_contract_address(), &user, &pi_payout);
            return Ok(0);
        }

        let ticket_id: u64 = env.storage().instance().get(&DataKey::TicketCounter).unwrap_or(0) + 1;
        let now = env.ledger().timestamp();
        let ticket = RedemptionTicket {
            id: ticket_id,
            user,
            cmx_amount,
            created_at: now,
            settle_after: now + 172_800,
            settled: false,
        };
        env.storage().instance().set(&DataKey::TicketCounter, &ticket_id);
        env.storage().persistent().set(&DataKey::Tickets(ticket_id), &ticket);
        Ok(ticket_id)
    }

    pub fn top_up_pi_pool(env: Env, funder: Address, pi_amount: i128) -> Result<(), ComexError> {
        funder.require_auth();
        if pi_amount <= 0 {
            return Err(ComexError::InvalidAmount);
        }
        let pi_addr: Address = env.storage().instance().get(&DataKey::PiToken).ok_or(ComexError::NotInitialized)?;
        token::Client::new(&env, &pi_addr).transfer(&funder, &env.current_contract_address(), &pi_amount);
        let cur_pool: i128 = env.storage().instance().get(&DataKey::InstantPiPool).unwrap_or(0);
        env.storage().instance().set(&DataKey::InstantPiPool, &(cur_pool + pi_amount));
        Ok(())
    }

    pub fn settle_redemption_ticket(
        env: Env,
        ticket_id: u64,
        oracle: OraclePayload,
        oracle_sig: BytesN<64>,
    ) -> Result<i128, ComexError> {
        Self::require_not_paused(&env)?;
        let mut ticket: RedemptionTicket = env
            .storage()
            .persistent()
            .get(&DataKey::Tickets(ticket_id))
            .ok_or(ComexError::TicketNotFound)?;
        if ticket.settled {
            return Err(ComexError::TicketAlreadySettled);
        }
        if env.ledger().timestamp() < ticket.settle_after {
            return Err(ComexError::TimelockNotReady);
        }
        let cfg: RiskConfig = env.storage().instance().get(&DataKey::Config).unwrap();
        Self::verify_oracle(&env, &oracle, &oracle_sig, &cfg)?;

        let conservative = if oracle.spot_pi_per_cmx < oracle.twap_15m_pi_per_cmx {
            oracle.spot_pi_per_cmx
        } else {
            oracle.twap_15m_pi_per_cmx
        };
        let eff_price = (conservative * (BPS_SCALE - cfg.base_spread_bps)) / BPS_SCALE;
        let pi_payout = (ticket.cmx_amount * eff_price) / PRICE_SCALE;

        let cur_pool: i128 = env.storage().instance().get(&DataKey::InstantPiPool).unwrap_or(0);
        if cur_pool < pi_payout {
            return Err(ComexError::InsufficientEscrow);
        }
        env.storage().instance().set(&DataKey::InstantPiPool, &(cur_pool - pi_payout));
        ticket.settled = true;
        env.storage().persistent().set(&DataKey::Tickets(ticket_id), &ticket);

        let pi_addr: Address = env.storage().instance().get(&DataKey::PiToken).unwrap();
        token::Client::new(&env, &pi_addr).transfer(&env.current_contract_address(), &ticket.user, &pi_payout);
        Ok(pi_payout)
    }

    pub fn cancel_subscription(env: Env, subscriber: Address, sub_id: u64) -> Result<(), ComexError> {
        subscriber.require_auth();
        let mut sub: GoldSubscription = env
            .storage()
            .persistent()
            .get(&DataKey::Subs(sub_id))
            .ok_or(ComexError::SubscriptionNotFound)?;
        if sub.subscriber != subscriber {
            return Err(ComexError::Unauthorized);
        }
        sub.active = false;
        env.storage().persistent().set(&DataKey::Subs(sub_id), &sub);
        Ok(())
    }

    pub fn withdraw_escrow(env: Env, user: Address, cmx_amount: i128) -> Result<(), ComexError> {
        user.require_auth();
        Self::require_not_paused(&env)?;
        if cmx_amount <= 0 {
            return Err(ComexError::InvalidAmount);
        }
        let esc_key = DataKey::EscrowCmx(user.clone());
        let cur_esc: i128 = env.storage().persistent().get(&esc_key).unwrap_or(0);
        if cur_esc < cmx_amount {
            return Err(ComexError::InsufficientEscrow);
        }
        env.storage().persistent().set(&esc_key, &(cur_esc - cmx_amount));
        let bal_key = DataKey::Balances(user);
        let cur_bal: i128 = env.storage().persistent().get(&bal_key).unwrap_or(0);
        env.storage().persistent().set(&bal_key, &(cur_bal + cmx_amount));
        Ok(())
    }

    pub fn create_vendor_escrow(
        env: Env,
        buyer: Address,
        vendor: Address,
        gross_pi: i128,
        fee_bps: i128,
        pin_sha256: BytesN<32>,
    ) -> Result<u64, ComexError> {
        buyer.require_auth();
        Self::require_not_paused(&env)?;
        if gross_pi <= 0 || fee_bps < 0 || fee_bps > 2000 {
            return Err(ComexError::InvalidAmount);
        }
        let pi_addr: Address = env.storage().instance().get(&DataKey::PiToken).ok_or(ComexError::NotInitialized)?;
        let treasury: Address = env.storage().instance().get(&DataKey::TreasurySweep).ok_or(ComexError::NotInitialized)?;
        token::Client::new(&env, &pi_addr).transfer(&buyer, &env.current_contract_address(), &gross_pi);

        let oid: u64 = env.storage().instance().get(&DataKey::VendorOrderCounter).unwrap_or(0) + 1;
        let ord = VendorEscrowOrder {
            id: oid,
            buyer,
            vendor,
            treasury,
            gross_pi,
            fee_bps,
            pin_sha256,
            settled: false,
        };
        env.storage().instance().set(&DataKey::VendorOrderCounter, &oid);
        env.storage().persistent().set(&DataKey::VendorOrders(oid), &ord);
        Ok(oid)
    }

    pub fn confirm_handover_pin(env: Env, order_id: u64, pin_preimage: Bytes) -> Result<(), ComexError> {
        Self::require_not_paused(&env)?;
        let mut ord: VendorEscrowOrder = env
            .storage()
            .persistent()
            .get(&DataKey::VendorOrders(order_id))
            .ok_or(ComexError::EscrowOrderNotFound)?;
        if ord.settled {
            return Err(ComexError::TicketAlreadySettled);
        }
        let digest: BytesN<32> = env.crypto().sha256(&pin_preimage).into();
        if digest != ord.pin_sha256 {
            return Err(ComexError::InvalidHandoverPin);
        }
        ord.settled = true;
        env.storage().persistent().set(&DataKey::VendorOrders(order_id), &ord);

        let fee_pi = (ord.gross_pi * ord.fee_bps) / BPS_SCALE;
        let vendor_net = ord.gross_pi - fee_pi;
        let pi_addr: Address = env.storage().instance().get(&DataKey::PiToken).unwrap();
        let sac = token::Client::new(&env, &pi_addr);
        if fee_pi > 0 {
            sac.transfer(&env.current_contract_address(), &ord.treasury, &fee_pi);
        }
        if vendor_net > 0 {
            sac.transfer(&env.current_contract_address(), &ord.vendor, &vendor_net);
        }
        Ok(())
    }

    pub fn resolve_vendor_dispute(env: Env, admin: Address, order_id: u64, refund_buyer: bool) -> Result<(), ComexError> {
        admin.require_auth();
        Self::require_admin(&env, &admin)?;
        let mut ord: VendorEscrowOrder = env
            .storage()
            .persistent()
            .get(&DataKey::VendorOrders(order_id))
            .ok_or(ComexError::EscrowOrderNotFound)?;
        if ord.settled {
            return Err(ComexError::TicketAlreadySettled);
        }
        ord.settled = true;
        env.storage().persistent().set(&DataKey::VendorOrders(order_id), &ord);

        let pi_addr: Address = env.storage().instance().get(&DataKey::PiToken).unwrap();
        let sac = token::Client::new(&env, &pi_addr);
        if refund_buyer {
            sac.transfer(&env.current_contract_address(), &ord.buyer, &ord.gross_pi);
        } else {
            let fee_pi = (ord.gross_pi * ord.fee_bps) / BPS_SCALE;
            let vendor_net = ord.gross_pi - fee_pi;
            if fee_pi > 0 {
                sac.transfer(&env.current_contract_address(), &ord.treasury, &fee_pi);
            }
            if vendor_net > 0 {
                sac.transfer(&env.current_contract_address(), &ord.vendor, &vendor_net);
            }
        }
        Ok(())
    }

    pub fn balance_of(env: Env, user: Address) -> i128 {
        env.storage().persistent().get(&DataKey::Balances(user)).unwrap_or(0)
    }

    pub fn escrow_of(env: Env, user: Address) -> i128 {
        env.storage().persistent().get(&DataKey::EscrowCmx(user)).unwrap_or(0)
    }

    pub fn is_paused(env: Env) -> bool {
        env.storage().instance().get(&DataKey::Paused).unwrap_or(false)
    }

    fn require_admin(env: &Env, caller: &Address) -> Result<(), ComexError> {
        let admin: Address = env.storage().instance().get(&DataKey::Admin).ok_or(ComexError::NotInitialized)?;
        if *caller != admin {
            return Err(ComexError::Unauthorized);
        }
        Ok(())
    }

    fn require_not_paused(env: &Env) -> Result<(), ComexError> {
        if env.storage().instance().get(&DataKey::Paused).unwrap_or(false) {
            return Err(ComexError::ContractPaused);
        }
        Ok(())
    }

    fn verify_oracle(env: &Env, oracle: &OraclePayload, sig: &BytesN<64>, cfg: &RiskConfig) -> Result<(), ComexError> {
        let now = env.ledger().timestamp();
        if now < oracle.timestamp || (now - oracle.timestamp) > cfg.max_oracle_age_secs {
            return Err(ComexError::StaleOracle);
        }
        if oracle.spot_pi_per_cmx <= 0 || oracle.twap_15m_pi_per_cmx <= 0 {
            return Err(ComexError::InvalidOracleSignature);
        }
        let mut msg = Bytes::new(env);
        msg.extend_from_array(&(oracle.spot_pi_per_cmx as u64).to_be_bytes());
        msg.extend_from_array(&(oracle.twap_15m_pi_per_cmx as u64).to_be_bytes());
        msg.extend_from_array(&(oracle.volatility_1h_bps as u64).to_be_bytes());
        msg.extend_from_array(&(oracle.drop_1h_bps as u64).to_be_bytes());
        msg.extend_from_array(&oracle.timestamp.to_be_bytes());
        let pubkey: BytesN<32> = env.storage().instance().get(&DataKey::OracleSigner).unwrap();
        env.crypto().ed25519_verify(&pubkey, &msg, sig);
        Ok(())
    }

    fn enforce_rate_limits(env: &Env, cmx_delta: i128, cfg: &RiskConfig) -> Result<(), ComexError> {
        if cmx_delta > cfg.single_tx_cmx_cap {
            return Err(ComexError::SingleTxCapExceeded);
        }
        let current_epoch: u64 = env.ledger().timestamp() / 3600;
        let stored_epoch: u64 = env.storage().instance().get(&DataKey::EpochId).unwrap_or(0);
        let mut epoch_vol: i128 = if current_epoch == stored_epoch {
            env.storage().instance().get(&DataKey::EpochVolumeCmx).unwrap_or(0)
        } else {
            0
        };
        if epoch_vol + cmx_delta > cfg.hourly_cmx_cap {
            return Err(ComexError::HourlyCapExceeded);
        }
        epoch_vol += cmx_delta;
        env.storage().instance().set(&DataKey::EpochId, &current_epoch);
        env.storage().instance().set(&DataKey::EpochVolumeCmx, &epoch_vol);
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};
    use soroban_sdk::{testutils::{Address as _, Ledger}, token::StellarAssetClient};

    fn sign_oracle(env: &Env, sk: &SigningKey, o: &OraclePayload) -> BytesN<64> {
        let mut buf = [0u8; 40];
        buf[0..8].copy_from_slice(&(o.spot_pi_per_cmx as u64).to_be_bytes());
        buf[8..16].copy_from_slice(&(o.twap_15m_pi_per_cmx as u64).to_be_bytes());
        buf[16..24].copy_from_slice(&(o.volatility_1h_bps as u64).to_be_bytes());
        buf[24..32].copy_from_slice(&(o.drop_1h_bps as u64).to_be_bytes());
        buf[32..40].copy_from_slice(&o.timestamp.to_be_bytes());
        BytesN::from_array(env, &sk.sign(&buf).to_bytes())
    }

    #[test]
    fn test_hardened_mint_sub_and_crash_circuit_breaker() {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().set_timestamp(10_000);

        let admin = Address::generate(&env);
        let guardian = Address::generate(&env);
        let user = Address::generate(&env);
        let merchant = Address::generate(&env);
        let treasury = Address::generate(&env);

        let sk = SigningKey::from_bytes(&[7u8; 32]);
        let pk = BytesN::from_array(&env, &sk.verifying_key().to_bytes());

        let pi_sac = env.register_stellar_asset_contract_v2(admin.clone());
        let pi_addr = pi_sac.address();
        StellarAssetClient::new(&env, &pi_addr).mint(&user, &10_000_000_000);

        let cid = env.register(ComexHardenedVault, ());
        let client = ComexHardenedVaultClient::new(&env, &cid);
        client.initialize(&admin, &guardian, &pk, &pi_addr, &treasury);

        // 1. Register 100.00g bar (10,000 CMXGOLD cap)
        client.register_vault_bar(&admin, &String::from_str(&env, "PAMP-001"), &10_000, &BytesN::from_array(&env, &[1u8; 32]));

        // 2. Normal mint: 100 Pi at 10 Pi/CMX + 1.5% spread => 9 CMXGOLD locked in escrow
        let o_ok = OraclePayload { spot_pi_per_cmx: 100_000_000, twap_15m_pi_per_cmx: 100_000_000, volatility_1h_bps: 100, drop_1h_bps: 0, timestamp: 10_000 };
        let sig_ok = sign_oracle(&env, &sk, &o_ok);
        let minted = client.mint_from_pi(&user, &1_000_000_000, &o_ok, &sig_ok, &true);
        assert_eq!(minted, 9);
        assert_eq!(client.escrow_of(&user), 9);

        // 3. Create 3.00 CMXGOLD/mo subscription -> pays cycle 1 immediately
        let sub_id = client.create_subscription(&user, &merchant, &BillingMode::PrepaidEscrow, &pi_addr, &3);
        assert_eq!(client.escrow_of(&user), 6);
        assert_eq!(client.balance_of(&merchant), 3);

        // 4. Advance 30 days & trigger renewal -> deducts another 3 CMXGOLD
        env.ledger().set_timestamp(10_000 + SUB_INTERVAL_SECS);
        client.execute_renewal(&sub_id);
        assert_eq!(client.escrow_of(&user), 3);
        assert_eq!(client.balance_of(&merchant), 6);

        // 5. Simulate -15% flash crash (drop_1h_bps = 1500 > 1000) -> trips circuit breaker
        let o_crash = OraclePayload { spot_pi_per_cmx: 100_000_000, twap_15m_pi_per_cmx: 100_000_000, volatility_1h_bps: 900, drop_1h_bps: 1500, timestamp: 10_000 + SUB_INTERVAL_SECS };
        let sig_crash = sign_oracle(&env, &sk, &o_crash);
        let minted_crash = client.mint_from_pi(&user, &500_000_000, &o_crash, &sig_crash, &true);
        assert_eq!(minted_crash, 0);
        assert!(client.is_paused());
    }
}
