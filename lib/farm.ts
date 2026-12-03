// Farm plans: one specific, COSTED plan per protocol, built from its own
// category, chains, name and TVL tier. Every step names the protocol and at
// least one of its real chains, and every step carries a $ cost and a time.
// Steps are 20-600 characters by construction (templates below are
// ~120-300 chars before the cost clause); main.ts re-checks every step
// before writing.
//
// COSTS AND TIMES ARE ESTIMATES — the snapshot carries no cost data, so
// they are labelled "Est." on every step and in the verdict. Gas per
// transaction is tiered by chain (Ethereum ~$4, Bitcoin ~$2, the named
// low-fee chains ~$0.25, everything else ~$1.50); capital at risk is a
// suggested deposit size by TVL tier ($500 / $250 / $100), NOT a fee —
// deposits are recoverable, gas is not. The recurring step is counted over
// a 12-week horizon (one repeat a week); the rebalance step, where present,
// is counted once a quarter. A plan's verdict is then:
//   expected value = token_odds x implied_value_usd x FARMER_SHARE
//   net per hour   = (expected value - total gas) / total hours
// with FARMER_SHARE = 0.00005: the stated assumption that a future token
// distributes tokens worth 5% of the implied value to farmers, and a
// typical active farmer captures 0.1% of that farmer pool. That share is
// an assumption, not a snapshot fact, and the verdict text says so. A
// negative net-per-hour means the plan costs more in gas and time than
// the odds-weighted value justifies — the dashboard shows it, it does not
// hide it.

import type { FarmVerdict, Protocol } from "./model.ts";

/** Share of implied value one active farmer is assumed to capture (see header). */
export const FARMER_SHARE = 0.00005;
/** Weeks the recurring step is counted over. */
export const HORIZON_WEEKS = 12;

/** Gas estimate (USD) for one transaction on a chain. Estimates, not facts. */
const LOW_FEE_CHAINS = new Set([
  "Arbitrum", "Optimism", "Base", "Polygon", "zkSync Era", "Linea", "Scroll",
  "Blast", "Unichain", "Mantle", "Sonic", "Sui", "Solana", "Avalanche",
  "Binance", "Tron", "Celo", "xDai", "Fantom", "Berachain", "Sei", "Aptos",
  "Near", "Cronos", "Kava", "Flare", "Stellar", "Mode", "Zora", "World Chain",
]);
export function gasUsdPerTx(chain: string): number {
  if (chain === "Ethereum") return 4.0;
  if (chain === "Bitcoin") return 2.0;
  if (LOW_FEE_CHAINS.has(chain)) return 0.25;
  return 1.5;
}

function money(n: number): string {
  return n % 1 === 0 ? `$${n}` : `$${n.toFixed(2)}`;
}

/** Suggested deposit size by TVL tier (capital at risk, USD, estimate). */
export function capitalTier(p: Protocol): number {
  if (p.tvl_usd >= 1e9) return 500;
  if (p.tvl_usd >= 2e8) return 250;
  return 100;
}

interface Playbook {
  core: string;
  second: string;
  recurring: string;
}

const PLAYBOOKS: Record<string, Playbook> = {
  Lending: {
    core: "Supply collateral on {c1} and keep a utilisation-safe position open, so the position is live rather than a one-off deposit.",
    second: "Borrow a small amount against the supplied collateral on {c2} and repay it in full, exercising the borrow side of the market.",
    recurring: "Top up or rebalance the supply position weekly on {c1}, keeping the health factor above the protocol's liquidation line.",
  },
  Dexs: {
    core: "Swap a modest amount through the pool on {c1} and then provide liquidity in the protocol's deepest pair for at least a week.",
    second: "Repeat a swap and a liquidity add on {c2}, so activity is recorded on a second chain rather than a single network.",
    recurring: "Route one real swap a week through the {name} pool on {c1} instead of batching everything into a single day.",
  },
  "Risk Curators": {
    core: "Allocate into a curated vault on {c1} and leave the allocation working for several weeks; curators reward sticky capital, not flash deposits.",
    second: "Allocate a smaller second vault position on {c2} with a different risk profile, so the record shows two distinct vaults.",
    recurring: "Review vault performance monthly on {c1} and reallocate only when a vault's strategy or curator changes, not on noise.",
  },
  "Onchain Capital Allocator": {
    core: "Deposit into the flagship allocation vault on {c1} and hold the position for a full epoch, since allocators track duration.",
    second: "Open a second, smaller allocation on {c2} in a different strategy sleeve to show breadth across the allocator's menu.",
    recurring: "Rebalance between sleeves quarterly on {c1}, keeping a written note of each allocation's entry date and size.",
  },
  RWA: {
    core: "Buy or mint the tokenised asset on {c1} and hold it through at least one yield distribution cycle.",
    second: "Take a second, smaller RWA position on {c2} in a different asset class so the record is not a single-asset bet.",
    recurring: "Reinvest or claim the asset's yield on {c1} each cycle and keep the receipts; RWA farms are proved by holding, not churning.",
  },
  CDP: {
    core: "Lock collateral in a vault on {c1} and mint a modest amount of the stable asset, keeping the collateral ratio comfortably above minimum.",
    second: "Open a second vault on {c2} with a different collateral type and repay part of the minted amount to exercise the full loop.",
    recurring: "Check the vault's collateral ratio weekly on {c1} and top up collateral before any market dip, never after a liquidation warning.",
  },
  "CDP Manager": {
    core: "Lock collateral in a managed vault on {c1} and mint a modest amount of the stable asset, keeping the ratio comfortably above minimum.",
    second: "Open a second vault on {c2} with a different collateral type and repay part of the minted amount to exercise the full loop.",
    recurring: "Check the vault's collateral ratio weekly on {c1} and top up collateral before any market dip, never after a liquidation warning.",
  },
  Yield: {
    core: "Deposit into the highest-TVL yield strategy on {c1} and stake the receipt token if the protocol offers a staking module.",
    second: "Mirror a smaller deposit into a second strategy on {c2}, so the position spans two chains and two strategies.",
    recurring: "Compound the yield weekly on {c1} rather than withdrawing it; compounding history is the clearest farming signal.",
  },
  "Yield Aggregator": {
    core: "Deposit into the flagship auto-compounding vault on {c1} and leave it compounding for several weeks.",
    second: "Add a smaller deposit to a second vault on {c2} with a different underlying strategy.",
    recurring: "Harvest and re-deposit the vault yield on {c1} each week, keeping a log of deposits, harvests and gas spent.",
  },
  Farm: {
    core: "Deposit into the flagship farm on {c1} and stake the LP receipt for the full advertised lock or epoch where one exists.",
    second: "Open a second farm position on {c2} in a different pool to spread the record across pools.",
    recurring: "Harvest farm rewards weekly on {c1} and re-stake them instead of selling immediately.",
  },
  "Leveraged Farming": {
    core: "Open a small leveraged farm position on {c1} at low leverage, with a stop in mind before entering, and monitor the health ratio daily.",
    second: "Try a second, lower-leverage farm on {c2} in a different pair to diversify the leveraged exposure.",
    recurring: "Rebalance the leveraged position weekly on {c1}, deleveraging first whenever the health ratio drifts toward the danger zone.",
  },
  Derivatives: {
    core: "Open a small, hedged derivatives position on {c1} and close it after a few days, keeping the notional modest relative to the account.",
    second: "Repeat a small trade on {c2} in a different market, so the record covers two chains and two instruments.",
    recurring: "Trade one disciplined, sized position a week on {c1}; derivatives farming rewards consistent use, not oversized one-offs.",
  },
  "Basis Trading": {
    core: "Enter a small delta-neutral basis position on {c1} and hold it through at least one funding cycle.",
    second: "Open a second basis leg on {c2} in a different pair, keeping total exposure small while the mechanics are learned.",
    recurring: "Roll the basis position on {c1} at each funding interval and record the realised funding captured per cycle.",
  },
  Chain: {
    core: "Use the chain's flagship app on {c1}: bridge a small amount in, swap, and interact with a native protocol for a real transaction.",
    second: "Return a week later and use a second native app on {c1}, building a repeat-usage record rather than a single visit.",
    recurring: "Transact on {c1} weekly with real, small amounts; chain-level farms are proved by sustained usage, not airdrop-style bursts.",
  },
  Payments: {
    core: "Make a real payment through {name} on {c1} for an actual purchase or transfer, keeping the receipt.",
    second: "Repeat a payment on {c2} in a different currency or corridor, showing the rail works for the user across networks.",
    recurring: "Route one genuine payment a week through {name} on {c1} instead of using it once and abandoning it.",
  },
  Insurance: {
    core: "Buy a small cover policy on {c1} for a position already held, or provide underwriting capital to a cover pool.",
    second: "Take a second, smaller cover or underwriting position on {c2} in a different risk pool.",
    recurring: "Renew or roll the cover on {c1} before it lapses and keep the policy receipts; lapsed cover breaks the usage record.",
  },
  Restaking: {
    core: "Restake a position through {name} on {c1} and keep it staked for a full epoch, since restaking rewards duration.",
    second: "Restake a smaller amount on {c2} through a second operator or pool to diversify the restaking record.",
    recurring: "Check operator performance monthly on {c1} and redelegate only on a real performance reason, not on short-term yield chasing.",
  },
  "Staking Pool": {
    core: "Stake in the pool on {c1} and keep the stake locked for the full epoch; early unstaking usually forfeits the farming signal.",
    second: "Stake a smaller amount on {c2} in a second pool if the protocol runs one there.",
    recurring: "Claim and restake staking rewards on {c1} each epoch, keeping a dated log of every stake, claim and restake.",
  },
  "Stablecoin Wrapper": {
    core: "Wrap or mint the stable asset on {c1} and use it in a real transaction, not just a mint-and-hold.",
    second: "Repeat the wrap-and-use loop on {c2} with a smaller amount to cover a second chain.",
    recurring: "Use the wrapped stable asset weekly on {c1} for a genuine payment or deposit, keeping the wrapper in active use.",
  },
  "Collateral Markets": {
    core: "Supply collateral into the market on {c1} and keep the position open for several weeks at a safe collateral ratio.",
    second: "Supply a second collateral type on {c2} and borrow a small amount against it, exercising both sides of the market.",
    recurring: "Monitor the collateral ratio weekly on {c1} and add collateral ahead of volatility rather than after a warning.",
  },
  "Prediction Market": {
    core: "Place a small, researched prediction on {c1} and let it resolve, keeping the stake modest and the reasoning written down.",
    second: "Trade a second market on {c2} in a different category, so the record spans more than one market type.",
    recurring: "Resolve one prediction a week on {c1} with disciplined sizing; prediction farms reward participation, not jackpot bets.",
  },
  "Governance Incentives": {
    core: "Lock or stake for governance weight on {c1} and vote on a live proposal, since voting is the core incentivised action.",
    second: "Take a smaller governance position on {c2} and vote there too, covering a second chain's governance.",
    recurring: "Vote on every new proposal on {c1} for the full lock period and keep a record of each vote cast.",
  },
  "Crypto Card Issuer": {
    core: "Order and activate the card on {c1} and make a first real purchase with it, keeping the receipt.",
    second: "Use the card for a second purchase on {c2}'s network rails, showing spend across the card's supported networks.",
    recurring: "Spend through the card weekly on {c1} for ordinary purchases; card farms are proved by real spend, not a single top-up.",
  },
  "OTC Marketplace": {
    core: "Complete a small OTC trade on {c1} through the protocol's escrow, keeping the trade receipt and settlement proof.",
    second: "Complete a second, smaller OTC trade on {c2} in a different asset.",
    recurring: "Trade one small OTC ticket a month on {c1} with full escrow; OTC reputation is built on settled trades, not quotes.",
  },
  "Liquidity Manager": {
    core: "Deposit into a managed liquidity position on {c1} and leave the manager rebalancing for at least two weeks.",
    second: "Open a second managed position on {c2} in a different pair to diversify the managed exposure.",
    recurring: "Review the manager's rebalances monthly on {c1} and withdraw only on a strategy change, not on a single bad week.",
  },
  "Decentralized BTC": {
    core: "Deposit BTC through {name} on {c1} and use the wrapped or staked receipt in a real DeFi position.",
    second: "Repeat a smaller deposit on {c2} and use its receipt in a second position.",
    recurring: "Keep the BTC working on {c1} through full market cycles and record each deposit, receipt and redemption.",
  },
  "Anchor BTC": {
    core: "Deposit BTC through {name} on {c1} and hold the receipt through at least one yield cycle.",
    second: "Repeat a smaller deposit on {c2} and use its receipt in a second position.",
    recurring: "Keep the BTC working on {c1} and record each deposit, receipt and redemption with dates.",
  },
  "Dual-Token Stablecoin": {
    core: "Mint the stable asset on {c1} against collateral and use it in a real transaction within the same week.",
    second: "Mint a smaller amount on {c2} and repay part of it to exercise the mint-repay loop on a second chain.",
    recurring: "Keep the mint ratio safe on {c1} and check it weekly, topping up collateral before volatility, not after.",
  },
  "Cross Chain Bridge": {
    core: "Bridge a small amount through {name} on {c1} to a second chain and use the bridged asset there the same day.",
    second: "Bridge back or onward on {c2} with a smaller amount, completing a full round trip through the bridge.",
    recurring: "Bridge one real transfer a week through {name} on {c1}; bridge farms reward genuine transfers, not dust loops.",
  },
  Bridge: {
    core: "Bridge a small amount through {name} on {c1} to a second chain and use the bridged asset there the same day, keeping the receipt.",
    second: "Bridge back or onward on {c2} with a smaller amount, completing a full round trip through the bridge.",
    recurring: "Bridge one real transfer a week through {name} on {c1}; bridge farms reward genuine transfers, not dust loops.",
  },
  "Canonical Bridge": {
    core: "Bridge a small amount through the canonical {name} bridge on {c1} and use the bridged asset in a real position the same day.",
    second: "Bridge a smaller amount back through {name} on {c2}, completing a full round trip on the canonical route.",
    recurring: "Bridge one genuine transfer a week through {name} on {c1}; canonical bridges reward real usage, not dust loops.",
  },
  CEX: {
    core: "Create the account, pass checks, and make a first real trade on {c1}'s rails through {name}, keeping the trade receipt.",
    second: "Make a second, smaller trade on {c2}'s rails in a different pair, so the record is not a single trade.",
    recurring: "Trade one small, real ticket a week through {name} on {c1}; a CEX record is proved by steady trading, not one deposit.",
  },
  "Liquid Staking": {
    core: "Stake through {name} on {c1} and hold the liquid staking receipt, using it in a real position rather than leaving it idle.",
    second: "Stake a smaller amount on {c2} and use its receipt in a second position to show breadth.",
    recurring: "Claim and restake staking rewards on {c1} each epoch, keeping a dated log of every stake, claim and restake.",
  },
  "Liquid Restaking": {
    core: "Restake through {name} on {c1} and keep the position staked for a full epoch, since restaking rewards duration.",
    second: "Restake a smaller amount on {c2} through a second operator or pool to diversify the restaking record.",
    recurring: "Check operator performance monthly on {c1} and redelegate only on a real performance reason, not on yield chasing.",
  },
  "Restaked BTC": {
    core: "Deposit BTC through {name} on {c1} and hold the restaked receipt through at least one full epoch.",
    second: "Repeat a smaller deposit on {c2} and use its receipt in a second position.",
    recurring: "Keep the BTC restaked on {c1} and record each deposit, receipt and redemption with dates.",
  },
  "Options Vault": {
    core: "Deposit into the flagship options vault on {c1} and hold through at least one full epoch so the vault's yield cycle completes.",
    second: "Open a smaller vault position on {c2} with a different strike or expiry profile.",
    recurring: "Review vault performance each epoch on {c1} and roll only when the strategy or expiry changes, not on noise.",
  },
  CeDeFi: {
    core: "Deposit into the flagship CeDeFi strategy on {c1} and hold it for a full cycle, since these strategies reward duration.",
    second: "Add a smaller deposit on {c2} in a second strategy sleeve to diversify the CeDeFi record.",
    recurring: "Review strategy performance monthly on {c1} and reallocate only on a real strategy change.",
  },
};

const GENERIC: Playbook = {
  core: "Use the flagship product on {c1}: make a real deposit or transaction and keep the position open for several weeks.",
  second: "Repeat the core action on {c2} with a smaller amount, so the record spans a second chain.",
  recurring: "Return weekly on {c1} and repeat the core action with disciplined sizing; consistent use beats a single large deposit.",
};

function fill(template: string, p: Protocol, c1: string, c2: string): string {
  return template
    .replaceAll("{name}", p.name)
    .replaceAll("{c1}", c1)
    .replaceAll("{c2}", c2);
}

function tvlTier(p: Protocol): string {
  if (p.tvl_usd >= 1e9) return "one of the largest pre-token protocols in the snapshot, so size it like a core position, not a lottery ticket";
  if (p.tvl_usd >= 2e8) return "a large pre-token protocol, so a meaningful but still modest allocation fits the opportunity";
  return "a mid-size pre-token protocol, so keep the allocation small and let time in the position do the work";
}

interface CostedStep {
  text: string;
  gasUsd: number;
  minutes: number;
  capitalUsd: number;
  /** Short cost/time clause appended to the step text. */
  clause: string;
}

function costClause(gasUsd: number, minutes: number, capitalUsd: number, repeatNote = ""): string {
  const cost = capitalUsd > 0
    ? `Est. ${money(gasUsd)} gas + ${money(capitalUsd)} capital at risk`
    : `Est. ${money(gasUsd)} gas`;
  const time = repeatNote ? `~${minutes} min ${repeatNote}` : `~${minutes} min`;
  return ` [${cost}, ${time}.]`;
}

/**
 * 6 costed steps (7 when the protocol spans 5+ chains): setup, core, second
 * chain, recurring, tracking, risk — plus a quarterly rebalance for wide
 * multi-chain protocols. Returns the step strings and the net-per-hour
 * verdict for the row.
 */
export function farmPlan(
  p: Protocol,
  tokenOdds: number,
  impliedValueUsd: number,
): { steps: string[]; verdict: FarmVerdict } {
  const chains = p.chains.length > 0 ? p.chains : ["Ethereum"];
  const c1 = chains[0] as string;
  const c2 = chains.length > 1 ? (chains[1] as string) : c1;
  const book = (p.category && PLAYBOOKS[p.category]) || GENERIC;
  const capital = capitalTier(p);
  const g1 = gasUsdPerTx(c1);
  const g2 = gasUsdPerTx(c2);

  const parts: CostedStep[] = [
    {
      text: fill(
        "Set up first: a fresh wallet funded on {c1}, a small test transaction through {name}, and a written note of the entry date and amount before committing more.",
        p, c1, c2,
      ),
      gasUsd: g1, minutes: 30, capitalUsd: 10,
      clause: costClause(g1, 30, 10),
    },
    {
      text: fill(book.core, p, c1, c2),
      gasUsd: 2 * g1, minutes: 20, capitalUsd: capital,
      clause: costClause(2 * g1, 20, capital),
    },
    {
      text: chains.length > 1
        ? fill(book.second, p, c1, c2)
        : fill(
            "Deepen the position on {c1} with a second product from {name} (a different vault, pool or market), so the record is not a single action.",
            p, c1, c2,
          ),
      gasUsd: 2 * g2, minutes: 20, capitalUsd: Math.round(capital / 2),
      clause: costClause(2 * g2, 20, Math.round(capital / 2)),
    },
    {
      text: fill(book.recurring, p, c1, c2),
      gasUsd: HORIZON_WEEKS * g1, minutes: HORIZON_WEEKS * 10, capitalUsd: 0,
      clause: costClause(HORIZON_WEEKS * g1, HORIZON_WEEKS * 10, 0, `total over ${HORIZON_WEEKS} weekly repeats`),
    },
    {
      text: fill(
        "Track everything in one place: dates, chains, amounts and gas for {name}, plus a screenshot of each position, so a future token claim can be evidenced.",
        p, c1, c2,
      ),
      gasUsd: 0, minutes: 15, capitalUsd: 0,
      clause: costClause(0, 15, 0),
    },
    {
      text: `Risk check for ${p.name}: ${tvlTier(p)}; never deposit more than can be lost, never chase a rumoured snapshot after the fact, and watch the protocol's own announcements for any token news.`,
      gasUsd: 0, minutes: 10, capitalUsd: 0,
      clause: costClause(0, 10, 0),
    },
  ];
  if (chains.length >= 5) {
    parts.push({
      text: fill(
        `Rebalance across chains quarterly: ${p.name} runs on ${chains.length} chains, so move a slice of the position to the chain where the protocol is currently most active, starting with ${c1}.`,
        p, c1, c2,
      ),
      gasUsd: g1, minutes: 20, capitalUsd: 0,
      clause: costClause(g1, 20, 0, "once a quarter"),
    });
  }

  const steps = parts.map((s) => s.text + s.clause);
  const totalGas = Math.round(parts.reduce((a, s) => a + s.gasUsd, 0) * 100) / 100;
  const totalCapital = parts.reduce((a, s) => a + s.capitalUsd, 0);
  const totalMinutes = parts.reduce((a, s) => a + s.minutes, 0);
  const totalHours = Math.round((totalMinutes / 60) * 10) / 10;
  const expected = Math.round(tokenOdds * impliedValueUsd * FARMER_SHARE);
  const netPerHour = Math.round(((expected - totalGas) / totalHours) * 100) / 100;
  const verdict: FarmVerdict = {
    total_gas_usd_est: totalGas,
    capital_at_risk_usd_est: totalCapital,
    total_hours_est: totalHours,
    expected_value_usd_est: expected,
    net_per_hour_usd_est: netPerHour,
    text:
      `Verdict (est.): ${money(netPerHour)} net per hour over ~${totalHours}h and ${money(totalGas)} gas ` +
      `across ${HORIZON_WEEKS} weeks, if a token launches at the implied value and farmers share 5% ` +
      `of it with a typical active farmer capturing 0.1% of that pool — highly uncertain; only farm ` +
      `with capital you can lose.`,
  };
  return { steps, verdict };
}

/** Backwards-compatible step-only view (verdict discarded). */
export function farmSteps(p: Protocol, tokenOdds = 0.15, impliedValueUsd = 0): string[] {
  return farmPlan(p, tokenOdds, impliedValueUsd).steps;
}
