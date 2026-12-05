// Messages between the browser and the competition server (Cloudflare Durable Object).
// Shared by both sides so that a change shows up as a type error in each.

import { DEFAULT_DATA } from '../engine/data';
import type { Action } from '../engine/engine';
import type { ExpansionLayout } from '../engine/expansion';

export type RoomStatus = 'lobby' | 'running' | 'ended' | 'cancelled';

export function cancellationError(code: string, started: boolean, confirmation: unknown): string | null {
  if (started) return confirmation === code ? null : 'Enter the competition code to confirm cancellation.';
  return confirmation === true ? null : 'Confirm cancellation of this competition.';
}

/** Omitted in open-factory competitions, including rooms created by older hosts. */
export interface DeliveryMission {
  item: string;
  quantity: number;
}

export function deliveryItems(maxTier = Infinity): string[] {
  return Object.values(DEFAULT_DATA.items).filter((item) => (item.tier ?? 1) <= maxTier).map((item) => item.id);
}

export function deliveryMissionError(value: unknown): string | null {
  if (value === undefined) return null;
  if (!value || typeof value !== 'object' || !('item' in value) || typeof value.item !== 'string' || !deliveryItems().includes(value.item)) {
    return 'Choose a valid mission item.';
  }
  if (!('quantity' in value) || typeof value.quantity !== 'number' || !Number.isSafeInteger(value.quantity) || value.quantity < 1) {
    return 'Delivery quantity must be a positive whole number.';
  }
  return null;
}

export interface RoomInfo {
  campaignCode?: string;
  campaignBoardPush?: boolean;
  capacity?: number;
  cancellationPending?: boolean;
  mission?: DeliveryMission;
  code: string;
  title: string;
  status: RoomStatus;
  mapId: string;
  durationSec: number;
  /** Server time (ms) when the competition started, or 0. */
  startedAt: number;
  endedAt: number;
  playerCount: number;
  /** Players per team; 1 means a solo competition (every player has a factory of their own). */
  teamSize: number;
  /** Number of teams in a team competition (0 in a solo competition). */
  teamCount: number;
  /** Whether players may choose their own team in the lobby. */
  lobbyPick: boolean;
  /** Whether players start small and buy extra floor areas (expansion). */
  expansion: boolean;
  /** Tier every factory starts at (1 to 3). */
  startTier: number;
  /** Highest unlockable tier. Older rooms allow all available tiers. */
  maxTier?: number;
  /** How the floors are divided for expansion (only while expansion is on). */
  expansionLayout?: ExpansionLayout;
  /** Share of defective output of every processing machine (0 means quality defects are off). */
  defectRate: number;
  /** How far below zero cash may go to buy materials (0 means no credit). */
  creditLimit: number;
  /** Player names; sent to the host only. */
  players?: { id: string; name: string; online: boolean; team: string | null }[];
  /** Teams of a team competition. A team's join code is sent to the host and to that team's members only. */
  teams?: TeamInfo[];
  /**
   * Host, in the lobby: teams that would be short at the start (after players without a
   * team are placed) and are not marked complete. While any are listed, Start is a force start.
   */
  notReady?: { id: string; no: number; members: number }[];
  /** The receiving player's team id, or null while unassigned. Sent to players only. */
  yourTeam?: string | null;
}

export interface TeamInfo {
  id: string;
  /** Team number, from 1; the client shows it as "Team n". */
  no: number;
  code?: string;
  /** The members said the team is complete: it takes no more players. */
  complete: boolean;
  members: { id: string; name: string }[];
}

export interface BoardRow {
  /** Authoritative deliveries and first completion time in ticks since room start. */
  mission?: { delivered: number; finishTick: number | null };
  /** Factory id: the team id in a team competition, the player id in a solo one. */
  id: string;
  /** Player name (solo) or "Team n" (teams). */
  name: string;
  /** Team number in a team competition. */
  teamNo?: number;
  /** Member names in a team competition. */
  members?: string[];
  rank: number;
  /** Rounded sum of cash, the scored share of equipment cost and purchased land. */
  netWorth: number;
  /** Older room servers send only the total. */
  worth?: { cash: number; equipment: number; land: number };
  revenue: number;
  profit: number;
  throughputPerMin: number;
  wip: number;
  leadSec: number;
  machines: number;
  /** Defective units returned by customers, and defective units removed by inspection stations. */
  defectsReturned: number;
  defectsCaught: number;
}

/** Coordinator update for one room. Only top and the authenticated factory's row reach a student. */
export interface CampaignStandings {
  code: string;
  asOf: number;
  final: boolean;
  top: BoardRow[];
  total: number;
  own: BoardRow[];
}

export type ServerMsg =
  | { t: 'room'; room: RoomInfo; serverTime: number }
  | { t: 'snapshot'; state: string; serverTime: number }
  | { t: 'ack'; seq: number; ok: boolean; error?: string; tick: number }
  | { t: 'board'; campaignCode?: string; rows: BoardRow[]; total: number; you?: BoardRow; final?: boolean; serverTime: number }
  | { t: 'error'; message: string };

export type ClientMsg =
  | { t: 'act'; seq: number; tick: number; action: Action }
  | { t: 'sync' }
  /** Host: start. Without force the server refuses while a team is neither full nor complete. */
  | { t: 'start'; force?: boolean }
  /** Player: mark their own team complete or open again. Host: the same for any team. */
  | { t: 'teamComplete'; complete: boolean; team?: string }
  | { t: 'end' }
  /** Player, in the lobby: join a team (null leaves it). Only when the host allows it. */
  | { t: 'pickTeam'; team: string | null }
  /** Host, in the lobby: move a player to a team (null makes them unassigned). */
  | { t: 'move'; player: string; team: string | null }
  /** Host, in the lobby: put every unassigned player in the smallest team, in random order. */
  | { t: 'balance' }
  | { t: 'ping' };

export interface CreateRoomRequest {
  capacity?: number;
  mission?: DeliveryMission;
  title: string;
  durationMin: number;
  /** Players per team, 1 to MAX_TEAM_SIZE; 1 is a solo competition. Default 1. */
  teamSize?: number;
  /** Number of teams when teamSize > 1, 2 to MAX_TEAMS. */
  teamCount?: number;
  /** Let players choose their team in the lobby. Default true. */
  lobbyPick?: boolean;
  /** Players start with part of the floor and buy the rest. Default true. */
  expansion?: boolean;
  /** Tier every factory starts at, 1 to 3. Default 1. */
  startTier?: number;
  /** Highest unlockable tier. Defaults to the map's highest tier. */
  maxTier?: number;
  /** Number and size of the areas for sale on each floor. Default: the 'standard' preset. */
  expansionLayout?: ExpansionLayout;
  /** Defect rate of every processing machine, one of DEFECT_RATE_CHOICES. Default DEFAULT_DEFECT_RATE. */
  defectRate?: number;
  /** Credit for materials below zero cash, one of CREDIT_LIMIT_CHOICES. Default DEFAULT_CREDIT_LIMIT. */
  creditLimit?: number;
}

export interface CreateRoomResponse {
  code: string;
  hostKey: string;
}

export interface JoinResponse {
  roomCode?: string;
  teamNo?: number;
  playerId: string;
  token: string;
}

/** Room codes avoid letters and digits that are easy to confuse (0/O, 1/I/L). */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
export const CAMP_CODE_LENGTH = CODE_LENGTH + 1;
export const MAX_CAMPAIGN_PLAYERS = 500;
export const MAX_CAMPAIGN_TEAMS = 250;

export function normaliseCompetitionCode(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CAMP_CODE_LENGTH);
}

export function isCampaignCode(s: string): boolean {
  return s.length === CAMP_CODE_LENGTH && s[0] === 'C' && [...s.slice(1)].every(c => CODE_ALPHABET.includes(c));
}

export const MAX_PLAYERS = 400;
export const MAX_TEAM_SIZE = 6;
export const MAX_TEAMS = 100;
/** Team join codes are 4 characters from CODE_ALPHABET. */
export const TEAM_CODE_LENGTH = 4;
export const MIN_DURATION_MIN = 3;
export const MAX_DURATION_MIN = 180;
/** Milliseconds per simulation tick (the engine runs at 10 ticks per second). */
export const TICK_MS = 100;

export function normaliseCode(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
}

export function normaliseTeamCode(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, TEAM_CODE_LENGTH);
}

/** Checks the team settings of a new room; returns an error message or null. */
export function teamSettingsError(teamSize: number, teamCount: number): string | null {
  if (!Number.isInteger(teamSize) || teamSize < 1 || teamSize > MAX_TEAM_SIZE) return `Team size must be 1 to ${MAX_TEAM_SIZE}.`;
  if (teamSize === 1) return null;
  if (!Number.isInteger(teamCount) || teamCount < 2 || teamCount > MAX_TEAMS) return `Number of teams must be 2 to ${MAX_TEAMS}.`;
  if (teamSize * teamCount > MAX_PLAYERS) return `A room holds at most ${MAX_PLAYERS} players.`;
  return null;
}

export function validName(s: string): string | null {
  const n = s.trim().replace(/\s+/g, ' ');
  return n.length >= 1 && n.length <= 24 ? n : null;
}
