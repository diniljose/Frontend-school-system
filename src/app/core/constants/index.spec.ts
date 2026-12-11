import { NAV_GROUPS } from './index';

describe('NAV_GROUPS', () => {
  it('does not expose the same route in multiple navigation groups', () => {
    const routes = NAV_GROUPS.flatMap(group => group.items.map(item => item.route));

    expect(new Set(routes).size).toBe(routes.length);
  });
});
