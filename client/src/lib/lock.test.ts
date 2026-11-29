import { describe, expect, it } from 'vitest';
import { afterWrongPin, hashCode, isUnlocked, lockMethods, pinMatches, pinWait, validPin } from './lock.ts';

describe('lock of «Einstellungen»', () => {
  it('hashes the PIN the same way on every device and checks it', () => {
    expect(hashCode('1234', 'salt')).toBe(hashCode('1234', 'salt'));
    expect(hashCode('1234', 'salt')).not.toBe(hashCode('1235', 'salt'));
    expect(hashCode('1234', 'salt')).not.toBe(hashCode('1234', 'other'));
    const rewards = { codeHash: hashCode('2468', 'abc'), codeSalt: 'abc' };
    expect(pinMatches(rewards, '2468')).toBe(true);
    expect(pinMatches(rewards, ' 2468 ')).toBe(true);
    expect(pinMatches(rewards, '1111')).toBe(false);
    expect(pinMatches({ codeHash: '', codeSalt: '' }, '')).toBe(false);
  });

  it('accepts 4 to 8 digits and stays open until its time is over', () => {
    expect(validPin('123')).toBe(false);
    expect(validPin('1234')).toBe(true);
    expect(validPin('12a4')).toBe(false);
    expect(validPin('123456789')).toBe(false);
    expect(isUnlocked(0, 10)).toBe(false);
    expect(isUnlocked(20, 10)).toBe(true);
    expect(isUnlocked(10, 10)).toBe(false);
  });

  it('offers the passkey first when there is one, then the PIN, and always the password', () => {
    expect(lockMethods({ passkeys: 1, passkeySupport: true, pin: true })).toEqual(['passkey', 'pin', 'password']);
    expect(lockMethods({ passkeys: 2, passkeySupport: true, pin: false })).toEqual(['passkey', 'password']);
    // A passkey this browser cannot use is not offered.
    expect(lockMethods({ passkeys: 1, passkeySupport: false, pin: true })).toEqual(['pin', 'password']);
    expect(lockMethods({ passkeys: 0, passkeySupport: true, pin: false })).toEqual(['password']);
  });

  it('makes guessing the PIN slow: five tries, then longer and longer waits', () => {
    let state = { fails: 0, until: 0 };
    for (let i = 0; i < 4; i++) state = afterWrongPin(state, 1000);
    expect(pinWait(state, 1000)).toBe(0);
    state = afterWrongPin(state, 1000);
    expect(pinWait(state, 1000)).toBe(30);
    expect(pinWait(state, 1000 + 29_500)).toBe(1);
    expect(pinWait(state, 1000 + 30_000)).toBe(0);
    state = afterWrongPin(state, 50_000);
    expect(pinWait(state, 50_000)).toBe(60);
    for (let i = 0; i < 20; i++) state = afterWrongPin(state, 0);
    expect(pinWait(state, 0)).toBe(15 * 60);
  });
});
