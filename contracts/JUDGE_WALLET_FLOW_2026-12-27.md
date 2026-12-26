# LiqWard judge wallet flow — Phase 1 isolated testnet demo (2026-12-27)

## Live judge-ready position (khula hai, rescue judge khud chala sakta hai)
- Contract: `CCFV6D3S6GKBO6UUSKM54KOTF6VCKMDWGWQCP2AC23C2JFXEHAO5ZYZD`
- Network: Stellar **testnet** (mainnet funds bilkul nahi)
- Position: 100 XLM collateral, 30 USDC Blend debt, reserve 10 USDC prefunded contract ke andar
- HF at open: **1.1969** (trigger 1.25 se neeche, target 1.35) — ledger 6457302
- Bindings validated pehle: Blend pool `CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF`,
  USDC SAC index **3**, XLM SAC index **0** (pool `get_reserve_list` se confirm);
  pool `get_positions` me liabilities {3: ...} asal debt dikha, no-debt sentinel nahi.

## Judge ko kya karna hai (safe tareeka)
1. Koi bhi Stellar testnet wallet (Freighter testnet mode) — **naya testnet-only wallet** use karein, mainnet seed kabhi nahi.
2. Friendbot se testnet XLM lein (fees ke liye): https://friendbot.stellar.org — verified, stranger wallet isi se fund hua (HTTP 200).
3. Blend USDC trustline jodein: asset `USDC`, issuer `GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56`.
   Trustline zaroori hai warna bounty transfer fail hoga.
4. Contract par `rescue(caller = apna wallet address)` call karein (Stellar Lab / Soroban RPC / website button).
   Koi number dena nahi hai — contract khud on-chain HF, fresh oracle price aur minimum repay calculate karta hai.
5. Result: reserve se ~3.403 USDC pool ko repay, caller ko 1% bounty (~0.034 USDC, cap 0.1) trustline par,
   HF ~1.1969 → ~1.3501. Tx hash Horizon/explorer par verify karein.

**USDC kharidna ya faucet zaroori NAHI hai** — reserve pehle se contract me prefunded hai.
Blend testnet faucet (https://testnet.blend.capital) site HTTP 200 check hua, lekin asal faucet claim flow
**UNTESTED** hai — is flow me uski zaroorat bhi nahi, isliye claim nahi kiya gaya.

## Proof cycle (alag isolated contract, pura chala kar band kiya)
- Contract: `CC55LED6TFQBFIC5LXIQUMAPZJRVTEBJQIII7VK43NSJJBW73B2LINWM`
- Stranger wallet `GBMRCWGDDTO6M6OKAMKN7ZZYSDWEKDLXOT5RGQGMOFBDLRLEHKGLGBGM` (friendbot-funded, owner nahi)
- Rescue tx `491d14bac98cfcc8d4fd803e9823b7e7419767c99b1b7091df066b7d4f0bcb34`, ledger **6457295**, SUCCESS
- HF 1.1969 → 1.3501, reserve 10 → 6.5625780 USDC (repay ~3.4033882 + bounty 0.0340338)
- Owner overpay: pehla attempt FAILED ledger 6457296 (wajah UNKNOWN), retry SUCCESS ledger 6457297,
  30 bheja, 3.4033818 refund wapas (Horizon effects verify)
- Close: 100 XLM wapas, ledger 6457298, SUCCESS (Horizon effects verify); debt 0, collateral dust 0.0001440 XLM bacha
- Saare 13 tx Horizon se independent readback: ledger match, success flag match (failed wala failed hi dikha)

## Seema imaandaari se
- Judge position permissionless hai: koi bhi pehle rescue kar de to HF 1.35 ho jayega aur dusra rescue
  healthy-reject hoga — yahi design hai; zaroorat pade to naya demo position khola ja sakta hai (~2 min).
- XLM price girne par HF aur neeche ja sakta hai (emergency band 1.15 → target 1.45 contract me hai).
- Historic V3 contract `CDUNDKOJLWKJRLXHYIO6SUEFHFRILSXMZLBMTQDEF54HGC2HRSYUQV2W` aur uska proof untouched hai.
- Final submission / licence: Noah ke faisle par, is kaam me nahi chhua.
