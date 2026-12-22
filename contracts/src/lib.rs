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
#[derive(Clone)]
pub struct P2PEscrow {
    pub seller: Address,
    pub buyer: Option<Address>,
    pub amount: i128,
    pub active: bool,
}

#[contracttype]
pub enum DataKey {
    Admin,
    PendingAdmin,
    Auditor,
    Treasury,
    Paused,
    TotalGrams,
    TotalSupply,
    Bar(Symbol),
    Balance(Address),
    Allowance(Address, Address),
    Escrow(u64),
    NextEscrowId,
}

#[contract]
pub struct ComexVaultContract;

#[contractimpl]
impl ComexVaultContract {
    pub fn init(env: Env, admin: Address, auditor: Address, treasury: Address) {
        if env.storage().instance().has(&DataKey::Admin) {
            panic!("Already initialized");
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Auditor, &auditor);
        env.storage().instance().set(&DataKey::Treasury, &treasury);
        env.storage().instance().set(&DataKey::Paused, &false);
        env.storage().instance().set(&DataKey::TotalGrams, &0_i128);
        env.storage().instance().set(&DataKey::TotalSupply, &0_i128);
        env.storage().instance().set(&DataKey::NextEscrowId, &1_u64);
    }

    pub fn decimals(_env: Env) -> u32 { 7 }
    pub fn name(env: Env) -> String { String::from_str(&env, "COMEX 999.9 Gold") }
    pub fn symbol(env: Env) -> String { String::from_str(&env, "CMXGOLD") }

    pub fn propose_admin(env: Env, new_admin: Address) {
        let admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
        admin.require_auth();
        env.storage().instance().set(&DataKey::PendingAdmin, &new_admin);
    }

    pub fn accept_admin(env: Env) {
        let pending: Address = env.storage().instance().get(&DataKey::PendingAdmin).expect("No pending admin");
        pending.require_auth();
        env.storage().instance().set(&DataKey::Admin, &pending);
        env.storage().instance().remove(&DataKey::PendingAdmin);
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

        let backed = grams * 100 * 10_000_000;
        let bar = GoldBar { serial, grams, tokens_backed: backed, assay_sha256, audited: false };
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
        assert!(cur_supply + amount <= total_grams * 100 * 10_000_000, "Exceeds physical gold reserve");

        Self::add_bal(&env, &to, amount);
        env.storage().instance().set(&DataKey::TotalSupply, &(cur_supply + amount));
    }

    pub fn transfer(env: Env, from: Address, to: Address, amount: i128) {
        assert!(!env.storage().instance().get(&DataKey::Paused).unwrap_or(false), "Contract paused");
        from.require_auth();
        Self::move_bal(&env, &from, &to, amount);
    }

    pub fn approve(env: Env, from: Address, spender: Address, amount: i128) {
        from.require_auth();
        assert!(amount >= 0, "Invalid allowance");
        env.storage().persistent().set(&DataKey::Allowance(from, spender), &amount);
    }

    pub fn allowance(env: Env, from: Address, spender: Address) -> i128 {
        env.storage().persistent().get(&DataKey::Allowance(from, spender)).unwrap_or(0)
    }

    pub fn transfer_from(env: Env, spender: Address, from: Address, to: Address, amount: i128) {
        assert!(!env.storage().instance().get(&DataKey::Paused).unwrap_or(false), "Contract paused");
        spender.require_auth();
        let allowed = Self::allowance(env.clone(), from.clone(), spender.clone());
        assert!(allowed >= amount, "Insufficient allowance");
        env.storage().persistent().set(&DataKey::Allowance(from.clone(), spender), &(allowed - amount));
        Self::move_bal(&env, &from, &to, amount);
    }

    pub fn sell_back(env: Env, holder: Address, amount: i128) {
        assert!(!env.storage().instance().get(&DataKey::Paused).unwrap_or(false), "Contract paused");
        holder.require_auth();
        let treasury: Address = env.storage().instance().get(&DataKey::Treasury).unwrap();
        Self::move_bal(&env, &holder, &treasury, amount);
    }

    pub fn redeem_burn(env: Env, holder: Address, amount: i128) {
        assert!(!env.storage().instance().get(&DataKey::Paused).unwrap_or(false), "Contract paused");
        holder.require_auth();
        let one_gram = 100 * 10_000_000_i128;
        assert!(amount >= one_gram && amount % one_gram == 0, "Redeem in 1.00g (100 CMXGOLD) multiples");

        Self::sub_bal(&env, &holder, amount);
        let grams_redeemed = amount / one_gram;
        let cur_supply: i128 = env.storage().instance().get(&DataKey::TotalSupply).unwrap_or(0);
        let cur_grams: i128 = env.storage().instance().get(&DataKey::TotalGrams).unwrap_or(0);
        env.storage().instance().set(&DataKey::TotalSupply, &(cur_supply - amount));
        env.storage().instance().set(&DataKey::TotalGrams, &(cur_grams - grams_redeemed));
    }

    pub fn create_p2p_offer(env: Env, seller: Address, amount: i128) -> u64 {
        assert!(!env.storage().instance().get(&DataKey::Paused).unwrap_or(false), "Contract paused");
        seller.require_auth();
        assert!(amount > 0, "Invalid escrow amount");

        let contract_addr = env.current_contract_address();
        Self::move_bal(&env, &seller, &contract_addr, amount);

        let id: u64 = env.storage().instance().get(&DataKey::NextEscrowId).unwrap_or(1);
        let escrow = P2PEscrow { seller, buyer: None, amount, active: true };
        env.storage().persistent().set(&DataKey::Escrow(id), &escrow);
        env.storage().instance().set(&DataKey::NextEscrowId, &(id + 1));
        id
    }

    pub fn lock_p2p_offer(env: Env, escrow_id: u64, buyer: Address) {
        buyer.require_auth();
        let mut escrow: P2PEscrow = env.storage().persistent().get(&DataKey::Escrow(escrow_id)).expect("Escrow not found");
        assert!(escrow.active && escrow.buyer.is_none(), "Offer unavailable");
        assert!(escrow.seller != buyer, "Cannot buy own offer");
        escrow.buyer = Some(buyer);
        env.storage().persistent().set(&DataKey::Escrow(escrow_id), &escrow);
    }

    pub fn release_p2p_offer(env: Env, escrow_id: u64, caller: Address) {
        caller.require_auth();
        let mut escrow: P2PEscrow = env.storage().persistent().get(&DataKey::Escrow(escrow_id)).expect("Escrow not found");
        assert!(escrow.active, "Escrow closed");
        let buyer = escrow.buyer.clone().expect("No buyer locked");
        let admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
        assert!(caller == escrow.seller || caller == admin, "Seller or Admin only");

        let treasury: Address = env.storage().instance().get(&DataKey::Treasury).unwrap();
        let fee = escrow.amount / 100;
        let net = escrow.amount - fee;
        let contract_addr = env.current_contract_address();

        Self::move_bal(&env, &contract_addr, &buyer, net);
        if fee > 0 {
            Self::move_bal(&env, &contract_addr, &treasury, fee);
        }
        escrow.active = false;
        env.storage().persistent().set(&DataKey::Escrow(escrow_id), &escrow);
    }

    pub fn cancel_p2p_offer(env: Env, escrow_id: u64, caller: Address) {
        caller.require_auth();
        let mut escrow: P2PEscrow = env.storage().persistent().get(&DataKey::Escrow(escrow_id)).expect("Escrow not found");
        assert!(escrow.active, "Escrow closed");
        let admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
        assert!((caller == escrow.seller && escrow.buyer.is_none()) || caller == admin, "Cannot cancel locked offer");

        let contract_addr = env.current_contract_address();
        Self::move_bal(&env, &contract_addr, &escrow.seller, escrow.amount);
        escrow.active = false;
        env.storage().persistent().set(&DataKey::Escrow(escrow_id), &escrow);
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

    fn add_bal(env: &Env, to: &Address, amt: i128) {
        let b: i128 = env.storage().persistent().get(&DataKey::Balance(to.clone())).unwrap_or(0);
        env.storage().persistent().set(&DataKey::Balance(to.clone()), &(b + amt));
    }

    fn sub_bal(env: &Env, from: &Address, amt: i128) {
        assert!(amt > 0, "Invalid amount");
        let b: i128 = env.storage().persistent().get(&DataKey::Balance(from.clone())).unwrap_or(0);
        assert!(b >= amt, "Insufficient CMXGOLD balance");
        env.storage().persistent().set(&DataKey::Balance(from.clone()), &(b - amt));
    }

    fn move_bal(env: &Env, from: &Address, to: &Address, amt: i128) {
        Self::sub_bal(env, from, amt);
        Self::add_bal(env, to, amt);
    }
}

#[cfg(test)]
mod test;
