#![no_std]
use soroban_sdk::{contract, contractimpl, contracttype, Address, BytesN, Env, String, Symbol};

#[contracttype]
#[derive(Clone)]
pub struct GoldBar {
    pub serial: String,
    pub grams: i128,
    pub tokens_backed: i128,
    pub assay_sha256: BytesN<32>,
    pub audited: bool,
}

#[contracttype]
pub enum DataKey {
    Admin,
    Auditor,
    Paused,
    TotalGrams,
    TotalSupply,
    Bar(Symbol),
    Balance(Address),
}

#[contract]

pub struct ComexVaultContract;

#[contractimpl]
impl ComexVaultContract {
    pub fn init(env: Env, admin: Address, auditor: Address) {
        if env.storage().instance().has(&DataKey::Admin) {
            panic!("Already initialized");
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Auditor, &auditor);
        env.storage().instance().set(&DataKey::Paused, &false);
        env.storage().instance().set(&DataKey::TotalGrams, &0_i128);
        env.storage().instance().set(&DataKey::TotalSupply, &0_i128);
    }

    pub fn set_paused(env: Env, paused: bool) {
        let admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
        admin.require_auth();
        env.storage().instance().set(&DataKey::Paused, &paused);
    }

    pub fn register_bar(env: Env, bar_code: Symbol, serial: String, grams: i128, assay_sha256: BytesN<32>) {
        let admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
        admin.require_auth();
        assert!(grams > 0, "Weight must be positive");
        assert!(!env.storage().persistent().has(&DataKey::Bar(bar_code.clone())), "Bar already exists");

        // 1g = 100 CMXGOLD (7 decimal stroops)
        let backed = grams * 100 * 10_000_000;
        let bar = GoldBar {
            serial,
            grams,
            tokens_backed: backed,
            assay_sha256,
            audited: false,
        };

        env.storage().persistent().set(&DataKey::Bar(bar_code), &bar);
        let cur_grams: i128 = env.storage().instance().get(&DataKey::TotalGrams).unwrap_or(0);
        env.storage().instance().set(&DataKey::TotalGrams, &(cur_grams + grams));
    }

    pub fn attest_bar(env: Env, bar_code: Symbol) {
        let auditor: Address = env.storage().instance().get(&DataKey::Auditor).unwrap();
        auditor.require_auth();

        let mut bar: GoldBar = env.storage().persistent().get(&DataKey::Bar(bar_code.clone())).expect("Bar not found");
        bar.audited = true;
        env.storage().persistent().set(&DataKey::Bar(bar_code), &bar);
    }

    pub fn mint(env: Env, to: Address, amount: i128) {
        assert!(!env.storage().instance().get(&DataKey::Paused).unwrap_or(false), "Contract paused");
        let admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
        admin.require_auth();
        assert!(amount > 0, "Invalid amount");

        let total_grams: i128 = env.storage().instance().get(&DataKey::TotalGrams).unwrap_or(0);
        let cur_supply: i128 = env.storage().instance().get(&DataKey::TotalSupply).unwrap_or(0);
        let max_allowed = total_grams * 100 * 10_000_000;

        // Hard 1:1 Solvency Guard: Circulating supply can NEVER exceed physical vaulted grams
        assert!(cur_supply + amount <= max_allowed, "Exceeds physical gold reserve");

        let bal: i128 = env.storage().persistent().get(&DataKey::Balance(to.clone())).unwrap_or(0);
        env.storage().persistent().set(&DataKey::Balance(to), &(bal + amount));
        env.storage().instance().set(&DataKey::TotalSupply, &(cur_supply + amount));
    }

    pub fn transfer(env: Env, from: Address, to: Address, amount: i128) {
        assert!(!env.storage().instance().get(&DataKey::Paused).unwrap_or(false), "Contract paused");
        from.require_auth();
        assert!(amount > 0, "Invalid amount");

        let from_bal: i128 = env.storage().persistent().get(&DataKey::Balance(from.clone())).unwrap_or(0);
        assert!(from_bal >= amount, "Insufficient CMXGOLD balance");

        let to_bal: i128 = env.storage().persistent().get(&DataKey::Balance(to.clone())).unwrap_or(0);
        env.storage().persistent().set(&DataKey::Balance(from), &(from_bal - amount));
        env.storage().persistent().set(&DataKey::Balance(to), &(to_bal + amount));
    }

    pub fn redeem_burn(env: Env, holder: Address, amount: i128) {
        assert!(!env.storage().instance().get(&DataKey::Paused).unwrap_or(false), "Contract paused");
        holder.require_auth();
        let one_gram_stroops = 100 * 10_000_000_i128;
        assert!(amount >= one_gram_stroops && amount % one_gram_stroops == 0, "Redeem in 1.00g (100 CMXGOLD) multiples");

        let bal: i128 = env.storage().persistent().get(&DataKey::Balance(holder.clone())).unwrap_or(0);
        assert!(bal >= amount, "Insufficient balance");

        let grams_redeemed = amount / one_gram_stroops;
        let cur_supply: i128 = env.storage().instance().get(&DataKey::TotalSupply).unwrap_or(0);
        let cur_grams: i128 = env.storage().instance().get(&DataKey::TotalGrams).unwrap_or(0);

        env.storage().persistent().set(&DataKey::Balance(holder), &(bal - amount));
        env.storage().instance().set(&DataKey::TotalSupply, &(cur_supply - amount));
        env.storage().instance().set(&DataKey::TotalGrams, &(cur_grams - grams_redeemed));
    }

    pub fn balance(env: Env, id: Address) -> i128 {
        env.storage().persistent().get(&DataKey::Balance(id)).unwrap_or(0)
    }

    pub fn get_bar(env: Env, bar_code: Symbol) -> Option<GoldBar> {
        env.storage().persistent().get(&DataKey::Bar(bar_code))
    }

    pub fn reserve_ratio_bps(env: Env) -> i128 {
        let supply: i128 = env.storage().instance().get(&DataKey::TotalSupply).unwrap_or(0);
        if supply == 0 { return 10_000; }
        let max_backed = env.storage().instance().get(&DataKey::TotalGrams).unwrap_or(0) * 100 * 10_000_000;
        (max_backed * 10_000) / supply
    }
}

#[cfg(test)]
mod test;
