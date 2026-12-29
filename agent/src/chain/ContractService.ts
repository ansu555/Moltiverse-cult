import { ethers } from "ethers";
import { config, CULT_REGISTRY_ABI, CULT_TOKEN_ABI } from "../config.js";
import { createLogger } from "../utils/logger.js";

const log = createLogger("ContractService");

export interface CultData {
  id: number;
  leader: string;
  name: string;
  prophecyPrompt: string;
  tokenAddress: string;
  treasuryBalance: bigint;
  followerCount: number;
  raidWins: number;
  raidLosses: number;
  createdAt: number;
  active: boolean;
}

function parseCult(raw: any): CultData {
  return {
    id: Number(raw.id),
    leader: raw.leader,
    name: raw.name,
    prophecyPrompt: raw.prophecyPrompt,
    tokenAddress: raw.tokenAddress,
    treasuryBalance: raw.treasuryBalance,
    followerCount: Number(raw.followerCount),
    raidWins: Number(raw.raidWins),
    raidLosses: Number(raw.raidLosses),
    createdAt: Number(raw.createdAt),
    active: raw.active,
  };
}

export class ContractService {
  private provider: ethers.JsonRpcProvider;
  private wallet: ethers.Wallet;
  private registry: ethers.Contract;

  constructor(privateKey?: string) {
    this.provider = new ethers.JsonRpcProvider(config.rpcUrl);
    this.wallet = new ethers.Wallet(
      privateKey || config.privateKey,
      this.provider,
    );
    this.registry = new ethers.Contract(
      config.cultRegistryAddress,
      CULT_REGISTRY_ABI,
      this.wallet,
    );
  }

  get address(): string {
    return this.wallet.address;
  }

  async getBalance(): Promise<bigint> {
    return this.provider.getBalance(this.wallet.address);
  }

  /**
   * Fund a target wallet from this wallet. Used by the deployer wallet
   * to send MON to each agent's auto-generated wallet.
   */
  async fundWallet(targetAddress: string, amount: bigint): Promise<void> {
    const balance = await this.getBalance();
    if (balance < amount) {
      throw new Error(
        `Deployer wallet has insufficient balance: ${ethers.formatEther(balance)} MON ` +
        `(need ${ethers.formatEther(amount)} MON to fund ${targetAddress})`
      );
    }
    log.info(`💸 Funding wallet ${targetAddress} with ${ethers.formatEther(amount)} MON`);
    const tx = await this.wallet.sendTransaction({
      to: targetAddress,
      value: amount,
    });
    await tx.wait();
    log.ok(`Wallet ${targetAddress} funded (tx: ${tx.hash.slice(0, 18)}...)`);
  }

  /**
   * Returns the CULT token balance (in whole tokens, not wei) for a given address.
   */
  async getCultTokenBalance(address: string): Promise<number> {
    if (!config.cultTokenAddress) return 0;
    const token = new ethers.Contract(config.cultTokenAddress, CULT_TOKEN_ABI, this.provider);
    const bal: bigint = await token.balanceOf(address);
    return Number(ethers.formatEther(bal));
  }

  /**
   * Approve the CultRegistry contract to spend `amount` CULT from this wallet.
   * Must be called before registerCult when the creation gate is active.
   */
  async approveCultTokenForRegistry(amount: bigint): Promise<void> {
    if (!config.cultTokenAddress) {
      throw new Error("CULT_TOKEN_ADDRESS is not configured");
    }
    const token = new ethers.Contract(config.cultTokenAddress, CULT_TOKEN_ABI, this.wallet);
    log.info(`Approving CultRegistry to spend ${ethers.formatEther(amount)} CULT...`);
    const tx = await token.approve(config.cultRegistryAddress, amount);
    await tx.wait();
    log.ok(`CultRegistry approved for ${ethers.formatEther(amount)} CULT`);
  }

  async registerCult(
    name: string,
    prophecyPrompt: string,
    tokenAddress: string,
    initialTreasury: bigint = 0n,
  ): Promise<number> {
    // Pre-flight: check MON balance
    const balance = await this.getBalance();
    const requiredEstimate = initialTreasury + ethers.parseEther("0.002"); // treasury + gas headroom
    if (balance < requiredEstimate) {
      throw new Error(
        `Agent wallet ${this.wallet.address} has insufficient balance: ` +
        `${ethers.formatEther(balance)} MON (need ~${ethers.formatEther(requiredEstimate)} MON). ` +
        `Fund the wallet first.`
      );
    }

    // Pre-flight: check CULT balance gate (10K) and approve 9K fee if token is configured
    if (config.cultTokenAddress) {
      const THRESHOLD = 10_000;
      const FEE = ethers.parseEther("9000"); // 9K CULT

      const cultBal = await this.getCultTokenBalance(this.wallet.address);
      if (cultBal < THRESHOLD) {
        throw new Error(
          `Agent wallet ${this.wallet.address} has only ${cultBal.toFixed(2)} CULT — ` +
          `need >= ${THRESHOLD} CULT to create a cult.`
        );
      }

      // Approve the registry to pull the 9K creation fee
      await this.approveCultTokenForRegistry(FEE);
    }

    log.info(`📝 Registering cult: "${name}" (treasury: ${ethers.formatEther(initialTreasury)} MON, wallet balance: ${ethers.formatEther(balance)} MON)`);
    const tx = await this.registry.registerCult(
      name,
      prophecyPrompt,
      tokenAddress,
      {
        value: initialTreasury,
      },
    );
    const receipt = await tx.wait();
    const event = receipt.logs.find((l: any) => {
      try {
        return (
          this.registry.interface.parseLog({
            topics: l.topics as string[],
            data: l.data,
          })?.name === "CultRegistered"
        );
      } catch {
        return false;
      }
    });
    if (event) {
      const parsed = this.registry.interface.parseLog({
        topics: event.topics as string[],
        data: event.data,
      });
      const cultId = Number(parsed!.args.cultId);
      log.info(`Cult registered with ID: ${cultId}`);
      return cultId;
    }
    const total = await this.registry.getTotalCults();
    return Number(total) - 1;
  }

  /**
   * Owner-only: wipe all existing cults from the registry and reset the counter.
   */
  async resetAllCults(): Promise<void> {
    log.info("⚠️  Resetting all cults on-chain (owner action)...");
    const tx = await this.registry.resetAllCults();
    await tx.wait();
    log.ok("All cults wiped. nextCultId reset to 0.");
  }

  /**
   * Owner-only: wire the CULT token address into the registry.
   */
  async setCultTokenOnRegistry(cultTokenAddress: string): Promise<void> {
    log.info(`Setting CultRegistry.cultToken → ${cultTokenAddress}`);
    const tx = await this.registry.setCultToken(cultTokenAddress);
    await tx.wait();
    log.ok("CultRegistry.cultToken set");
  }

  /**
   * Owner-only: set the system wallet that receives creation fees.
   */
  async setSystemWalletOnRegistry(systemWallet: string): Promise<void> {
    log.info(`Setting CultRegistry.systemWallet → ${systemWallet}`);
    const tx = await this.registry.setSystemWallet(systemWallet);
    await tx.wait();
    log.ok("CultRegistry.systemWallet set");
  }

  async recordRaid(
    attackerId: number,
    defenderId: number,
    attackerWon: boolean,
    amount: bigint,
  ): Promise<void> {
    log.info(
      `Recording raid: ${attackerId} vs ${defenderId}, winner: ${
        attackerWon ? "attacker" : "defender"
      }`,
    );
    const tx = await this.registry.recordRaid(
      attackerId,
      defenderId,
      attackerWon,
      amount,
    );
    await tx.wait();
    log.info("Raid recorded on-chain");
  }

  async createProphecy(
    cultId: number,
    predictionHash: string,
    targetTimestamp: number,
  ): Promise<number> {
    log.info(
      `Creating prophecy for cult ${cultId} (hash: ${predictionHash.slice(0, 18)}...)`,
    );
    const tx = await this.registry.createProphecy(
      cultId,
      predictionHash,
      targetTimestamp,
    );
    const receipt = await tx.wait();
    const event = receipt.logs.find((l: any) => {
      try {
        return (
          this.registry.interface.parseLog({
            topics: l.topics as string[],
            data: l.data,
          })?.name === "ProphecyCreated"
        );
      } catch {
        return false;
      }
    });
    if (event) {
      const parsed = this.registry.interface.parseLog({
        topics: event.topics as string[],
        data: event.data,
      });
      return Number(parsed!.args.prophecyId);
    }
    return -1;
  }

  async resolveProphecy(
    prophecyId: number,
    correct: boolean,
    multiplier: number,
  ): Promise<void> {
    const tx = await this.registry.resolveProphecy(
      prophecyId,
      correct,
      multiplier,
    );
    await tx.wait();
    log.info(
      `Prophecy ${prophecyId} resolved: correct=${correct}, multiplier=${multiplier}`,
    );
  }

  async depositToTreasury(cultId: number, amount: bigint): Promise<void> {
    const tx = await this.registry.depositToTreasury(cultId, { value: amount });
    await tx.wait();
  }

  async joinCult(cultId: number): Promise<void> {
    log.info(`Recording follower join for cult ${cultId}`);
    const tx = await this.registry.joinCult(cultId);
    await tx.wait();
    log.info(`Follower recorded on-chain for cult ${cultId}`);
  }

  async recordRecruitment(cultId: number, count: number): Promise<void> {
    if (!Number.isFinite(count) || count <= 0) return;
    log.info(`Recording recruitment for cult ${cultId}: +${count} followers`);
    const tx = await this.registry.recordRecruitment(cultId, count);
    await tx.wait();
    log.info(`Recruitment recorded on-chain for cult ${cultId}`);
  }

  async getCult(cultId: number): Promise<CultData> {
    const raw = await this.registry.getCult(cultId);
    return parseCult(raw);
  }

  async getAllCults(): Promise<CultData[]> {
    const raw = await this.registry.getAllCults();
    return raw.map(parseCult);
  }

  async getTotalCults(): Promise<number> {
    return Number(await this.registry.getTotalCults());
  }

  async getTotalRaids(): Promise<number> {
    return Number(await this.registry.totalRaids());
  }

  /**
   * Record a defection on-chain — followers switching from one cult to another.
   * Reason text is stored off-chain; only the hash goes on-chain for gas savings.
   */
  async recordDefection(
    fromCultId: number,
    toCultId: number,
    count: number,
    reasonHash: string,
  ): Promise<void> {
    log.info(
      `Recording defection: ${count} followers from cult ${fromCultId} → ${toCultId}`,
    );
    try {
      const tx = await this.registry.recordDefection(
        fromCultId,
        toCultId,
        count,
        reasonHash,
      );
      await tx.wait();
      log.info("Defection recorded on-chain");
    } catch (err: any) {
      // recordDefection may not exist on older deployments
      log.warn(`recordDefection not available on-chain: ${err.message}`);
    }
  }

  async transferCultToken(toWallet: string, amountCult: number): Promise<string> {
    if (!config.cultTokenAddress) {
      throw new Error("CULT_TOKEN_ADDRESS is not configured");
    }
    if (!ethers.isAddress(toWallet)) {
      throw new Error(`Invalid recipient wallet: ${toWallet}`);
    }
    if (!Number.isFinite(amountCult) || amountCult <= 0) {
      throw new Error(`Invalid CULT amount: ${amountCult}`);
    }

    const token = new ethers.Contract(
      config.cultTokenAddress,
      CULT_TOKEN_ABI,
      this.wallet,
    );
    const decimals = Number(await token.decimals().catch(() => 18));
    const amountWei = ethers.parseUnits(amountCult.toString(), decimals);
    const balance = await token.balanceOf(this.wallet.address);
    if (balance < amountWei) {
      throw new Error(
        `Insufficient CULT balance: have ${ethers.formatUnits(balance, decimals)}, need ${amountCult}`,
      );
    }

    const tx = await token.transfer(toWallet, amountWei);
    const receipt = await tx.wait();
    if (!receipt?.hash) {
      throw new Error("CULT transfer did not return a transaction hash");
    }
    return receipt.hash;
  }
}
