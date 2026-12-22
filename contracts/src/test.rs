#![cfg(test)]
use super::*;
use soroban_sdk::{testutils::Address as _, BytesN, Env, String, Symbol};

#[test]
fn test_rwa_solvency_audit_and_redemption_burn() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register(ComexVaultContract, ());
    let client = ComexVaultContractClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let auditor = Address::generate(&env);
    let pioneer_a = Address::generate(&env);
    let pioneer_b = Address::generate(&env);

    let treasury = Address::generate(&env);
    client.init(&admin, &auditor, &treasury);

    // 1. Register a 10g physical gold bar (backs 1,000 CMXGOLD)
    let bar_code = Symbol::new(&env, "BAR001");
    let serial = String::from_str(&env, "LBMA-9999-MY01");
    let assay_hash = BytesN::from_array(&env, &[0xAB; 32]);
    client.register_bar(&bar_code, &serial, &10, &assay_hash);

    // Verify bar is initially unattested until Auditor signs off
    let bar_before = client.get_bar(&bar_code).unwrap();
    assert_eq!(bar_before.audited, false);

    // 2. Auditor independently attests the physical gold bar
    client.attest_bar(&bar_code);
    let bar_after = client.get_bar(&bar_code).unwrap();
    assert_eq!(bar_after.audited, true);

    // 3. Mint 250 CMXGOLD (2.50g) to Pioneer A & transfer 100 CMXGOLD (1.00g) P2P to Pioneer B
    let one_cmx = 10_000_000_i128;
    client.mint(&pioneer_a, &(250 * one_cmx));
    client.transfer(&pioneer_a, &pioneer_b, &(100 * one_cmx));

    assert_eq!(client.balance(&pioneer_a), 150 * one_cmx);
    assert_eq!(client.balance(&pioneer_b), 100 * one_cmx);
    // Reserve ratio = 10g backed / 2.5g minted = 400% (40,000 bps)
    assert_eq!(client.reserve_ratio_bps(), 40_000);

    // 4. Pioneer B burns 100 CMXGOLD (1.00g) for physical wafer/jewellery pickup
    client.redeem_burn(&pioneer_b, &(100 * one_cmx));
    assert_eq!(client.balance(&pioneer_b), 0);
}

#[test]
#[should_panic(expected = "Exceeds physical gold reserve")]
fn test_security_blocks_unbacked_minting() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register(ComexVaultContract, ());
    let client = ComexVaultContractClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let auditor = Address::generate(&env);
    let attacker = Address::generate(&env);

    let treasury = Address::generate(&env);
    client.init(&admin, &auditor, &treasury);

    // Register only 1g (100 CMXGOLD max capacity)
    client.register_bar(
        &Symbol::new(&env, "BAR001"),
        &String::from_str(&env, "SERIAL1"),
        &1,
        &BytesN::from_array(&env, &[1u8; 32]),
    );

    // Attempt to mint 101 CMXGOLD (1.01g) -> MUST PANIC!
    client.mint(&attacker, &(101 * 10_000_000));
}

#[test]
#[should_panic(expected = "Contract paused")]
fn test_security_emergency_circuit_breaker() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register(ComexVaultContract, ());
    let client = ComexVaultContractClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let auditor = Address::generate(&env);
    let user = Address::generate(&env);

    let treasury = Address::generate(&env);
    client.init(&admin, &auditor, &treasury);
    client.register_bar(
        &Symbol::new(&env, "BAR001"),
        &String::from_str(&env, "SERIAL1"),
        &5,
        &BytesN::from_array(&env, &[2u8; 32]),
    );

    // Admin triggers emergency pause -> minting MUST PANIC
    client.set_paused(&true);
    client.mint(&user, &(10 * 10_000_000));
}

#[test]
#[should_panic(expected = "Redeem in 1.00g (100 CMXGOLD) multiples")]
fn test_security_blocks_sub_gram_physical_redemption() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register(ComexVaultContract, ());
    let client = ComexVaultContractClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let auditor = Address::generate(&env);
    let user = Address::generate(&env);

    let treasury = Address::generate(&env);
    client.init(&admin, &auditor, &treasury);
    client.register_bar(
        &Symbol::new(&env, "BAR001"),
        &String::from_str(&env, "SERIAL1"),
        &5,
        &BytesN::from_array(&env, &[3u8; 32]),
    );
    client.mint(&user, &(100 * 10_000_000));

    // Attempt to redeem 50 CMXGOLD (0.50g) -> MUST PANIC
    client.redeem_burn(&user, &(50 * 10_000_000));
}

#[test]
fn test_p2p_escrow_fee_split_and_buyback() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register(ComexVaultContract, ());
    let client = ComexVaultContractClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let auditor = Address::generate(&env);
    let treasury = Address::generate(&env);
    let seller = Address::generate(&env);
    let buyer = Address::generate(&env);

    client.init(&admin, &auditor, &treasury);
    client.register_bar(
        &Symbol::new(&env, "BAR001"),
        &String::from_str(&env, "LBMA-9999-MY01"),
        &10,
        &BytesN::from_array(&env, &[0xCC; 32]),
    );

    let one_cmx = 10_000_000_i128;
    client.mint(&seller, &(100 * one_cmx));

    let escrow_id = client.create_p2p_offer(&seller, &(100 * one_cmx));
    assert_eq!(client.balance(&seller), 0);

    client.lock_p2p_offer(&escrow_id, &buyer);
    client.release_p2p_offer(&escrow_id, &seller);

    assert_eq!(client.balance(&buyer), 99 * one_cmx);
    assert_eq!(client.balance(&treasury), 1 * one_cmx);

    client.sell_back(&buyer, &(49 * one_cmx));
    assert_eq!(client.balance(&buyer), 50 * one_cmx);
    assert_eq!(client.balance(&treasury), 50 * one_cmx);
}
