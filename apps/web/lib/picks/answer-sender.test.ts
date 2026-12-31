import { answerSender } from '@percho/shared/picks';
import { describe, expect, it, vi } from 'vitest';

const NOW = [0, 0];

describe('answerSender', () => {
  it('tries again until it goes through', async () => {
    const send = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    expect(await answerSender(NOW)(send)).toBe('sent');
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('says so after three tries', async () => {
    const send = vi.fn().mockResolvedValue(false);
    expect(await answerSender(NOW)(send)).toBe('failed');
    expect(send).toHaveBeenCalledTimes(3);
  });

  it('sends one at a time, and gives an answer up for a newer one', async () => {
    const answer = answerSender(NOW);
    const sent: string[] = [];
    let let1: (ok: boolean) => void = () => {};
    const first = answer(() => {
      sent.push('like');
      return new Promise((r) => {
        let1 = r;
      });
    });
    await vi.waitFor(() => expect(sent).toEqual(['like']));
    const second = answer(async () => sent.push('maybe') > 0);
    const third = answer(async () => sent.push('pass') > 0);
    expect(sent).toEqual(['like']);
    let1(false);
    expect(await Promise.all([first, second, third])).toEqual(['replaced', 'replaced', 'sent']);
    expect(sent).toEqual(['like', 'pass']);
  });
});
