import { describe, expect, it } from 'vitest';
import { fcmGone, fcmMessage, fcmRefusal } from './fcm-payload';

describe('fcmMessage', () => {
  it('carries the line and the path as flat data, under the keys the app reads', () => {
    expect(
      fcmMessage('fcm-token', {
        title: '2 new homes for Lily & Tom Chen',
        body: 'White Columns $649K and Sugarloaf $712K. Choose which to send.',
        path: '/agent/picks/send?id=abc',
        thread: 'abc',
      }),
    ).toEqual({
      message: {
        token: 'fcm-token',
        data: {
          title: '2 new homes for Lily & Tom Chen',
          message: 'White Columns $649K and Sugarloaf $712K. Choose which to send.',
          channelId: 'default',
          path: '/agent/picks/send?id=abc',
        },
        android: { priority: 'high' },
      },
    });
  });

  it('has no notification block: the app draws the push itself, in every state', () => {
    const { message } = fcmMessage('t', { title: 't', body: 'b', path: '/picks/x' });
    expect(message).not.toHaveProperty('notification');
    expect(message.android).not.toHaveProperty('notification');
    // Google takes strings only as data, and refuses the whole message otherwise.
    for (const value of Object.values(message.data)) expect(typeof value).toBe('string');
  });

  it('gives no tag for a thread: a second push must not replace the first', () => {
    const { message } = fcmMessage('t', { title: 't', body: 'b', path: '/picks/x', thread: 'x' });
    expect(Object.keys(message.data).sort()).toEqual(['channelId', 'message', 'path', 'title']);
    expect(JSON.stringify(message)).not.toContain('tag');
  });
});

/** Google's answers, as its HTTP v1 reference gives them. */
const unregistered = {
  error: {
    code: 404,
    message: 'Requested entity was not found.',
    status: 'NOT_FOUND',
    details: [
      { '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError', errorCode: 'UNREGISTERED' },
    ],
  },
};
const badToken = {
  error: {
    code: 400,
    message: 'The registration token is not a valid FCM registration token',
    status: 'INVALID_ARGUMENT',
    details: [
      {
        '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError',
        errorCode: 'INVALID_ARGUMENT',
      },
      {
        '@type': 'type.googleapis.com/google.rpc.BadRequest',
        fieldViolations: [
          {
            field: 'message.token',
            description: 'The registration token is not a valid FCM registration token',
          },
        ],
      },
    ],
  },
};
const badMessage = {
  error: {
    code: 400,
    message: "Invalid value at 'message.data[0].value' (TYPE_STRING), 3",
    status: 'INVALID_ARGUMENT',
    details: [
      {
        '@type': 'type.googleapis.com/google.rpc.BadRequest',
        fieldViolations: [{ field: 'message.data[0].value', description: 'Invalid value' }],
      },
    ],
  },
};

describe('fcmRefusal', () => {
  it('keeps FCM’s code word, else Google’s status, and whether the token is named', () => {
    expect(fcmRefusal(unregistered)).toEqual({ reason: 'UNREGISTERED', aboutToken: false });
    expect(fcmRefusal(badToken)).toEqual({ reason: 'INVALID_ARGUMENT', aboutToken: true });
    expect(fcmRefusal(badMessage)).toEqual({ reason: 'INVALID_ARGUMENT', aboutToken: false });
    expect(fcmRefusal({ error: { code: 404, status: 'NOT_FOUND' } })).toEqual({
      reason: 'NOT_FOUND',
      aboutToken: false,
    });
  });

  it('reads the token from the sentence when no field is named', () => {
    expect(
      fcmRefusal({
        error: {
          status: 'INVALID_ARGUMENT',
          message: 'The registration token is not a valid FCM registration token',
        },
      }),
    ).toEqual({ reason: 'INVALID_ARGUMENT', aboutToken: true });
  });

  it('makes nothing of an answer that is not Google’s', () => {
    for (const body of [null, undefined, 'Bad Gateway', [], {}, { error: 'nope' }]) {
      expect(fcmRefusal(body)).toEqual({ reason: null, aboutToken: false });
    }
  });
});

describe('fcmGone', () => {
  it('is true for an unregistered token and for a token Google will not take', () => {
    expect(fcmGone(fcmRefusal(unregistered))).toBe(true);
    expect(fcmGone({ reason: 'NOT_FOUND', aboutToken: false })).toBe(true);
    expect(fcmGone(fcmRefusal(badToken))).toBe(true);
  });

  it('is false for a message Google will not take: the token may be good', () => {
    expect(fcmGone(fcmRefusal(badMessage))).toBe(false);
  });

  it('is false for everything that may pass', () => {
    for (const reason of [
      'SENDER_ID_MISMATCH',
      'QUOTA_EXCEEDED',
      'UNAVAILABLE',
      'INTERNAL',
      'THIRD_PARTY_AUTH_ERROR',
      'UNAUTHENTICATED',
      'PERMISSION_DENIED',
      null,
    ]) {
      expect(fcmGone({ reason, aboutToken: false })).toBe(false);
      expect(fcmGone({ reason, aboutToken: true })).toBe(false);
    }
  });
});
