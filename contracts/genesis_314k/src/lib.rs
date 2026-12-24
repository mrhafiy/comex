#![no_std]
use soroban_sdk::{contract, contractimpl, contracttype, Address, Bytes, Env, String};

pub const MAX_SUPPLY_314K: u32 = 3140;

#[contracttype]
#[derive(Clone)]
pub enum NftKey {
    Admin,
    MintedCount,
    MinCmxGold,
    Owner(u32),
    Balance(Address),
}

#[contract]
pub struct ComexGenesis314k;

#[contractimpl]
impl ComexGenesis314k {
    pub fn init_nft(env: Env, admin: Address, min_cmxgold: i128) {
        if env.storage().instance().has(&NftKey::Admin) { panic!("ALREADY_INITIALIZED"); }
        admin.require_auth();
        env.storage().instance().set(&NftKey::Admin, &admin);
        env.storage().instance().set(&NftKey::MintedCount, &0u32);
        env.storage().instance().set(&NftKey::MinCmxGold, &min_cmxgold);
    }

    pub fn mint_wafer(env: Env, to: Address) -> u32 {
        let admin: Address = env.storage().instance().get(&NftKey::Admin).expect("NO_ADMIN");
        admin.require_auth();
        let minted: u32 = env.storage().instance().get(&NftKey::MintedCount).unwrap_or(0);
        if minted >= MAX_SUPPLY_314K { panic!("MAX_SUPPLY_3140_REACHED"); }
        let token_id = minted + 1;
        env.storage().persistent().set(&NftKey::Owner(token_id), &to);
        let bal: u32 = env.storage().persistent().get(&NftKey::Balance(to.clone())).unwrap_or(0);
        env.storage().persistent().set(&NftKey::Balance(to), &(bal + 1));
        env.storage().instance().set(&NftKey::MintedCount, &token_id);
        token_id
    }

    pub fn transfer_wafer(env: Env, from: Address, to: Address, token_id: u32) {
        from.require_auth();
        let owner: Address = env.storage().persistent().get(&NftKey::Owner(token_id)).expect("NOT_MINTED");
        if owner != from { panic!("NOT_TOKEN_OWNER"); }
        if from == to { return; }
        let fb: u32 = env.storage().persistent().get(&NftKey::Balance(from.clone())).unwrap_or(0);
        env.storage().persistent().set(&NftKey::Balance(from), &(fb - 1));
        let tb: u32 = env.storage().persistent().get(&NftKey::Balance(to.clone())).unwrap_or(0);
        env.storage().persistent().set(&NftKey::Balance(to.clone()), &(tb + 1));
        env.storage().persistent().set(&NftKey::Owner(token_id), &to);
    }

    pub fn owner_of(env: Env, token_id: u32) -> Address {
        env.storage().persistent().get(&NftKey::Owner(token_id)).expect("NOT_MINTED")
    }

    pub fn wafer_balance_of(env: Env, owner: Address) -> u32 {
        env.storage().persistent().get(&NftKey::Balance(owner)).unwrap_or(0)
    }

    pub fn total_supply(env: Env) -> u32 {
        env.storage().instance().get(&NftKey::MintedCount).unwrap_or(0)
    }

    pub fn collection_name(env: Env) -> String {
        String::from_str(&env, "COMEX Genesis 3.14K Edition")
    }

    pub fn wafer_svg_bytes(env: Env, token_id: u32) -> Bytes {
        if token_id == 0 || token_id > MAX_SUPPLY_314K { panic!("INVALID_TOKEN_ID"); }
        let d = [
            b'0' + ((token_id / 1000) % 10) as u8,
            b'0' + ((token_id / 100) % 10) as u8,
            b'0' + ((token_id / 10) % 10) as u8,
            b'0' + (token_id % 10) as u8,
        ];
        let mut out = Bytes::new(&env);
        out.extend_from_slice(b"<svg xmlns='http:");
        out.extend_from_slice(b"//www.w3.");
        out.extend_from_slice(b"org/2000/svg' viewBox='0 0 240 320' shape-rendering='crispEdges'>");
        out.extend_from_slice(b"<rect width='240' height='320' rx='12' fill='#064E3B' stroke='#F59E0B' stroke-width='6'/>");
        out.extend_from_slice(b"<rect x='14' y='14' width='212' height='292' fill='none' stroke='#FBBF24' stroke-width='3' stroke-dasharray='4 2'/>");
        out.extend_from_slice(b"<text x='120' y='48' fill='#FDE68A' font-family='monospace' font-size='22' font-weight='bold' text-anchor='middle'>COMEX</text>");
        out.extend_from_slice(b"<text x='120' y='66' fill='#FCD34D' font-family='monospace' font-size='10' text-anchor='middle'>GENESIS 3.14K EDITION</text>");
        out.extend_from_slice(b"<rect x='68' y='84' width='104' height='144' rx='10' fill='#043927' stroke='#94A3B8' stroke-width='4'/>");
        out.extend_from_slice(b"<rect x='78' y='94' width='84' height='124' rx='6' fill='#F59E0B' stroke='#FDE68A' stroke-width='3'/>");
        out.extend_from_slice(b"<path d='M96 122h48v8h-10v32h-8v-32h-12v32h-8v-32h-10z' fill='#78350F'/>");
        out.extend_from_slice(b"<text x='120' y='188' fill='#451A03' font-family='monospace' font-size='11' font-weight='bold' text-anchor='middle'>NO. ");
        out.extend_from_slice(&d);
        out.extend_from_slice(b"</text><text x='120' y='203' fill='#78350F' font-family='monospace' font-size='8' text-anchor='middle'>3.14K GENESIS</text>");
        out.extend_from_slice(b"<rect x='74' y='252' width='92' height='26' rx='4' fill='#FBBF24' stroke='#92400E' stroke-width='2'/>");
        out.extend_from_slice(b"<text x='120' y='269' fill='#451A03' font-family='monospace' font-size='12' font-weight='bold' text-anchor='middle'>NO. ");
        out.extend_from_slice(&d);
        out.extend_from_slice(b"</text></svg>");
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use soroban_sdk::testutils::Address as _;

    #[test]
    fn test_mint_transfer_and_onchain_svg() {
        let env = Env::default();
        env.mock_all_auths();
        let cid = env.register(ComexGenesis314k, ());
        let client = ComexGenesis314kClient::new(&env, &cid);

        let admin = Address::generate(&env);
        let alice = Address::generate(&env);
        let bob = Address::generate(&env);

        client.init_nft(&admin, &0);
        assert_eq!(client.mint_wafer(&alice), 1);
        assert_eq!(client.wafer_balance_of(&alice), 1);

        client.transfer_wafer(&alice, &bob, &1);
        assert_eq!(client.owner_of(&1), bob);
        assert_eq!(client.wafer_balance_of(&alice), 0);
        assert_eq!(client.wafer_balance_of(&bob), 1);

        let svg = client.wafer_svg_bytes(&1);
        assert!(svg.len() > 800);
    }

    #[test]
    #[should_panic(expected = "INVALID_TOKEN_ID")]
    fn test_rejects_token_3141_svg() {
        let env = Env::default();
        let cid = env.register(ComexGenesis314k, ());
        let client = ComexGenesis314kClient::new(&env, &cid);
        client.wafer_svg_bytes(&3141);
    }
}
