// 앱은 항상 전체 게임, 웹은 체험판. 스토어 이미지를 찍을 때만 웹도 전체 게임
const fullGameOn = (os: string, flag?: string): boolean => {
  let value = false;
  jest.isolateModules(() => {
    jest.doMock('react-native', () => ({ Platform: { OS: os } }));
    if (flag === undefined) delete process.env.EXPO_PUBLIC_FULL_GAME;
    else process.env.EXPO_PUBLIC_FULL_GAME = flag;
    value = require('../edition').FULL_GAME;
  });
  return value;
};

describe('edition', () => {
  afterEach(() => {
    delete process.env.EXPO_PUBLIC_FULL_GAME;
    jest.dontMock('react-native');
  });

  it.each(['ios', 'android'])('opens the full game on %s', os => {
    expect(fullGameOn(os)).toBe(true);
  });

  it('limits the web version to the demo', () => {
    expect(fullGameOn('web')).toBe(false);
    expect(fullGameOn('web', '0')).toBe(false);
  });

  it('shows the full game on web only when building store images', () => {
    expect(fullGameOn('web', '1')).toBe(true);
  });
});
