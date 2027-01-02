import { describe, expect, it } from 'vitest';
import { homesToThem, picksToBuyer, toAgent, toBuyer } from './notice';

const origin = 'https://www.percho.co';

describe('toAgent', () => {
  const notice = toAgent({
    origin,
    threadId: 't1',
    name: 'Emily',
    community: 'Canterbury Reserve',
    body: 'Can you show me around <b>in person</b>?',
  });

  it('opens the client in the app', () => {
    expect(notice.push).toMatchObject({
      title: 'Emily · Canterbury Reserve',
      path: '/agent/clients/t1',
    });
    expect(notice.mail.text).toContain(`${origin}/messages/client/t1`);
  });

  it('names no address to reply to, and says so', () => {
    expect(notice.mail.replyTo).toBeUndefined();
    expect(notice.mail.text).toContain('does not reach them');
  });

  it('escapes what the buyer wrote', () => {
    expect(notice.mail.html).toContain('&lt;b&gt;in person&lt;/b&gt;');
    expect(notice.mail.html).not.toContain('<b>in person');
  });
});

describe('toBuyer', () => {
  it('opens the thread, and a reply goes to the agent', () => {
    const { push, mail } = toBuyer({
      origin,
      threadId: 't1',
      agentName: 'Ana Lee',
      agentEmail: 'ana@example.com',
      body: 'Saturday works',
    });
    expect(push).toMatchObject({ title: 'Ana Lee', body: 'Saturday works', path: '/messages/t1' });
    expect(mail).toMatchObject({ fromName: 'Ana Lee via Percho', replyTo: 'ana@example.com' });
    expect(mail.html).toContain(`${origin}/messages/t1`);
  });
});

describe('picksToBuyer', () => {
  const of = (homes: number) =>
    picksToBuyer({
      origin,
      pickId: 'p1',
      code: 'abc',
      title: 'Homes for Emily',
      agentName: 'Ana Lee',
      agentEmail: 'ana@example.com',
      homes,
    }).push;

  it('says what was sent', () => {
    expect(of(0).title).toBe('Ana Lee sent you Community Picks');
    expect(of(1).title).toBe('Ana Lee sent you a new home');
    expect(of(3).title).toBe('Ana Lee sent you 3 new homes');
    expect(of(0).path).toBe('/picks/abc');
  });
});

describe('homesToThem', () => {
  const of = (line: string) =>
    homesToThem({
      origin,
      pickId: 'p1',
      code: 'abc',
      title: 'Homes for Emily',
      agentName: 'Ana Lee',
      agentEmail: 'ana@example.com',
      homes: 2,
      threadId: 't1',
      path: '/messages/t1',
      line,
    });

  it('is the line, and opens the conversation the homes stand in', () => {
    expect(of('Want to go see them?').push).toMatchObject({
      title: 'Ana Lee',
      body: 'Want to go see them?',
      path: '/messages/t1',
      thread: 't1',
    });
  });

  it('says what came when nothing was written', () => {
    expect(of('').push).toMatchObject({
      title: 'Ana Lee sent you 2 new homes',
      body: 'Homes for Emily',
    });
  });

  it('opens the list from an email, where the homes are without the app', () => {
    const { mail } = of('Want to go see them?');
    expect(mail.text).toContain(`${origin}/p/abc`);
    expect(mail.text).toContain('Want to go see them?');
    expect(mail.replyTo).toBe('ana@example.com');
  });
});
