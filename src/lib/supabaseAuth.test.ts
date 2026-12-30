import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  describeSupabaseAuthError,
  isPlaceholderEnvValue,
  shouldFlushOutboxOnAuthEvent,
  syncGateDecision,
} from './supabaseAuth';

describe('syncGateDecision', () => {
  it('syncs only when configured with a session', () => {
    assert.equal(syncGateDecision({ configured: true, hasSession: true }), 'sync');
  });
  it('waits (queue kept) when signed out', () => {
    assert.equal(syncGateDecision({ configured: true, hasSession: false }), 'wait_sign_in');
  });
  it('waits when env unset, session or not', () => {
    assert.equal(syncGateDecision({ configured: false, hasSession: false }), 'wait_not_configured');
    assert.equal(syncGateDecision({ configured: false, hasSession: true }), 'wait_not_configured');
  });
});

describe('shouldFlushOutboxOnAuthEvent', () => {
  it('flushes on sign-in, refresh and restored session', () => {
    for (const e of ['SIGNED_IN', 'TOKEN_REFRESHED', 'INITIAL_SESSION']) {
      assert.equal(shouldFlushOutboxOnAuthEvent(e, true), true, e);
    }
  });
  it('never flushes without a session or on sign-out', () => {
    assert.equal(shouldFlushOutboxOnAuthEvent('SIGNED_IN', false), false);
    assert.equal(shouldFlushOutboxOnAuthEvent('SIGNED_OUT', false), false);
    assert.equal(shouldFlushOutboxOnAuthEvent('SIGNED_OUT', true), false);
    assert.equal(shouldFlushOutboxOnAuthEvent('USER_UPDATED', true), false);
  });
});

describe('isPlaceholderEnvValue', () => {
  it('treats unset and placeholder values as unconfigured', () => {
    for (const v of [undefined, null, '', '  ', '<anon/publishable key>', 'your-anon-key']) {
      assert.equal(isPlaceholderEnvValue(v), true, String(v));
    }
  });
  it('accepts real-looking values', () => {
    assert.equal(isPlaceholderEnvValue('https://ucdgaydcehssmzvrbszx.supabase.co'), false);
    assert.equal(isPlaceholderEnvValue('sb_publishable_abc123'), false);
  });
});

describe('describeSupabaseAuthError', () => {
  it('maps common failures to plain language', () => {
    assert.match(describeSupabaseAuthError(new Error('Invalid login credentials')), /do not match/);
    assert.match(describeSupabaseAuthError({ message: 'Email not confirmed' }), /not confirmed/);
    assert.match(describeSupabaseAuthError(new Error('Failed to fetch')), /Could not reach Supabase/);
    assert.match(describeSupabaseAuthError(new Error('Invalid API key')), /anon\/publishable/);
  });
  it('falls back without throwing on odd shapes', () => {
    assert.match(describeSupabaseAuthError(null), /Sign-in failed/);
    assert.match(describeSupabaseAuthError('boom'), /boom/);
  });
});

import { parseSupabaseRecoveryUrl, validateRecoveryPasswords } from './supabaseAuth';

describe('parseSupabaseRecoveryUrl', () => {
  it('detects dashboard recovery hash links', () => {
    assert.deepEqual(
      parseSupabaseRecoveryUrl({ hash: '#access_token=secret&refresh_token=x&type=recovery' }),
      { kind: 'recovery' },
    );
  });
  it('detects app-requested PKCE recovery returns', () => {
    assert.deepEqual(
      parseSupabaseRecoveryUrl({ search: '?supabase_recovery=1&code=abc' }),
      { kind: 'recovery' },
    );
  });
  it('detects bare PKCE code returns on the Site URL', () => {
    assert.deepEqual(parseSupabaseRecoveryUrl({ search: '?code=abc' }), { kind: 'recovery' });
  });
  it('maps expired links to a fresh-link message without echoing tokens', () => {
    const state = parseSupabaseRecoveryUrl({
      hash: '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
    });
    assert.equal(state?.kind, 'error');
    assert.match(state && state.kind === 'error' ? state.message : '', /expired/);
  });
  it('ignores ordinary visits', () => {
    assert.equal(parseSupabaseRecoveryUrl({ hash: '', search: '?utm=x' }), null);
    assert.equal(parseSupabaseRecoveryUrl({}), null);
  });
});

describe('validateRecoveryPasswords', () => {
  it('requires length and a match', () => {
    assert.match(validateRecoveryPasswords('short', 'short') ?? '', /8 characters/);
    assert.match(validateRecoveryPasswords('long-enough', 'different') ?? '', /do not match/);
    assert.equal(validateRecoveryPasswords('long-enough', 'long-enough'), null);
  });
});
