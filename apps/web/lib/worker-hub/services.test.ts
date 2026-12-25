import { describe, expect, it } from 'vitest';
import { parseDisabled } from './host-parsers';
import { mayAsk, serviceOf } from './services';

describe('what may be asked of a service', () => {
  it('never lets the reporter be switched off: nothing would be left to switch it on', () => {
    expect(mayAsk('mac-report', 'stop')).toBe(false);
    expect(mayAsk('mac-report', 'restart')).toBe(true);
    expect(mayAsk('codex-research', 'stop')).toBe(true);
  });

  it('lets only render workers finish their job first', () => {
    expect(mayAsk('render-worker-cpu-2', 'drain')).toBe(true);
    expect(mayAsk('share-cuts', 'drain')).toBe(false);
  });

  it('describes every render worker alike, and one it does not know not at all', () => {
    expect(serviceOf('render-worker-4')).toBe(serviceOf('render-worker'));
    expect(serviceOf('something-new')).toBeNull();
  });
});

describe('parseDisabled', () => {
  it('reads the labels switched off, in either wording', () => {
    const text = `
	disabled services = {
		"com.docker.helper" => enabled
		"com.percho.codex-research" => disabled
		"com.percho.old" => true
		"com.percho.share-cuts" => false
	}`;
    expect([...parseDisabled(text)]).toEqual(['com.percho.codex-research', 'com.percho.old']);
    expect(parseDisabled('').size).toBe(0);
  });
});
