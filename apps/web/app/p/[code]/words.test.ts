import { describe, expect, it } from 'vitest';
import { WORDS } from './words';

const { en, zh } = WORDS;

describe('the page’s words', () => {
  it('shows the server’s lines as they came in English', () => {
    expect(en.criteria('4+ bedrooms')).toBe('4+ bedrooms');
    expect(en.basis('24 min to Duluth')).toBe('24 min to Duluth');
    expect(en.specs('4 bd · 4 ba · 2,805 sq ft · built 2019')).toBe(
      '4 bd · 4 ba · 2,805 sq ft · built 2019',
    );
  });

  it('turns the brief into Chinese by its shape, names kept', () => {
    expect(
      [
        '$650K – $850K',
        'Under $600K',
        '5+ bedrooms',
        'Northview or Lambert High',
        'Riverwatch Middle',
      ].map(zh.criteria),
    ).toEqual([
      '$650K – $850K',
      '$600K 以内',
      '5 房以上',
      'Northview 或 Lambert 高中',
      'Riverwatch 初中',
    ]);
  });

  it('turns the year, the place to stay near and the preferences', () => {
    expect(
      [
        'Built 2015 or later',
        'Within 30 min of Windermere',
        'One level preferred',
        'No HOA preferred',
        'Built 2015 or later preferred',
      ].map(zh.criteria),
    ).toEqual([
      '2015 年以后建成',
      '距 Windermere 30 分钟内',
      '优先单层',
      '优先无 HOA',
      '优先 2015 年以后建成',
    ]);
  });

  it('turns why a community is there', () => {
    expect(
      [
        '24 min to Duluth',
        'Built 2019–2022',
        'Built 2003',
        '4 homes that fit sold here in the past year',
        '1 home that fits sold here in the past year',
        '4 one-level homes for sale or sold this year',
        '2 homes with no HOA for sale or sold this year',
        'HOA about $239 a month',
      ].map(zh.basis),
    ).toEqual([
      '到 Duluth 24 分钟',
      '2019–2022 年建成',
      '2003 年建成',
      '过去一年成交 4 套符合条件的',
      '过去一年成交 1 套符合条件的',
      '今年在售或成交的单层 4 套',
      '今年在售或成交的无 HOA 房 2 套',
      'HOA 约 $239/月',
    ]);
  });

  it('turns a card’s figures, a home’s rooms and its tags', () => {
    expect([zh.figureValue('6 min'), zh.figureLabel('to I-85'), zh.figureLabel('schools')]).toEqual(
      ['6 分钟', '到 I-85', '学区'],
    );
    expect(zh.figureValue('A+')).toBe('A+');
    expect(zh.specs('4 bd · 4 ba · 2,805 sq ft · built 2019')).toBe(
      '4 卧 · 4 卫 · 2,805 平方英尺 · 2019 年建',
    );
    expect(['One level', 'No HOA', 'HOA $95/mo'].map(zh.tag)).toEqual([
      '单层',
      '无 HOA',
      'HOA $95/月',
    ]);
    expect(zh.kind('Eat & drink')).toBe('餐饮');
  });

  it('shows a line it does not know as it came', () => {
    expect(zh.basis('Something new')).toBe('Something new');
    expect(zh.kind('Golf')).toBe('Golf');
    expect(zh.criteria('Gated')).toBe('Gated');
  });

  it('counts and names in its own order', () => {
    expect(zh.homesFit(5, 0)).toBe('5 套符合条件的在售房');
    expect(zh.homesFit(5, 2)).toBe('5 套符合条件的在售 · 2 套新上');
    expect(zh.shortlistCount(3, 2, 1)).toBe('喜欢 3 · 再看看 2 · 不合适 1');
    expect(zh.send('Vivian')).toBe('把我的选择发给 Vivian');
    expect(en.homesFit(1, 0)).toBe('1 home for sale that fits');
  });
});
