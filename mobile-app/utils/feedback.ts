import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * Sounds and haptics for the moments that should feel good: a quest claimed, a
 * quest approved, a level reached, something bought from the store.
 *
 * Sounds are on by default with a switch in Settings (stored per device). Every
 * call is fire-and-forget and swallows its own errors: a sound that fails to
 * play must never break the action it decorates. The files are short tones made
 * for ACADIA (assets/sounds), not samples from elsewhere.
 */

export type SoundName = 'tap' | 'coin' | 'success' | 'levelup' | 'whoosh' | 'error' | 'purchase';

const FILES: Record<SoundName, number> = {
  tap: require('../assets/sounds/tap.wav'),
  coin: require('../assets/sounds/coin.wav'),
  success: require('../assets/sounds/success.wav'),
  levelup: require('../assets/sounds/levelup.wav'),
  whoosh: require('../assets/sounds/whoosh.wav'),
  error: require('../assets/sounds/error.wav'),
  purchase: require('../assets/sounds/purchase.wav'),
};

const STORAGE_KEY = 'acadia-sounds-on';
let soundsOn = true;
let loaded = false;
const listeners = new Set<(on: boolean) => void>();
const players: Partial<Record<SoundName, AudioPlayer>> = {};

async function loadPreference() {
  if (loaded) return;
  loaded = true;
  try {
    const v = await AsyncStorage.getItem(STORAGE_KEY);
    if (v === 'off') soundsOn = false;
  } catch {
    // Storage unavailable: keep the default.
  }
  listeners.forEach((l) => l(soundsOn));
}
void loadPreference();

export function areSoundsOn(): boolean {
  return soundsOn;
}

export async function setSoundsOn(on: boolean): Promise<void> {
  soundsOn = on;
  listeners.forEach((l) => l(on));
  try {
    await AsyncStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    // Not saved; the switch still applies until the app restarts.
  }
}

export function onSoundsChange(listener: (on: boolean) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function play(name: SoundName): void {
  if (!soundsOn) return;
  try {
    let p = players[name];
    if (!p) {
      p = createAudioPlayer(FILES[name]);
      p.volume = name === 'tap' ? 0.35 : 0.7;
      players[name] = p;
    }
    p.seekTo(0);
    p.play();
  } catch {
    // Autoplay rules, a missing file, a busy audio session: never fatal.
  }
}

function buzz(kind: 'light' | 'medium' | 'success' | 'error'): void {
  if (Platform.OS === 'web') return;
  try {
    if (kind === 'success') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else if (kind === 'error') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    else void Haptics.impactAsync(kind === 'light' ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium);
  } catch {
    // Devices without a vibration motor.
  }
}

/** A light tap: buttons, chips, switching tabs. */
export const tap = () => { play('tap'); buzz('light'); };
/** XP earned or claimed. */
export const coin = () => { play('coin'); buzz('medium'); };
/** Something done: a quest approved, a wish answered. */
export const success = () => { play('success'); buzz('success'); };
/** A level reached or a badge unlocked. */
export const levelUp = () => { play('levelup'); buzz('success'); };
/** Bought from the store. */
export const purchase = () => { play('purchase'); buzz('success'); };
/** Switching between profiles on a shared phone. */
export const whoosh = () => { play('whoosh'); buzz('light'); };
/** Something refused: wrong PIN, not enough XP. */
export const oops = () => { play('error'); buzz('error'); };
