"""Stand-in Novig prices laid over the real Christmas slate."""
import random
def with_novig(net, at='2026-12-24T23:15:00Z', shift=0):
    random.seed(4)
    for g in net.live['games']:
        g['nov'] = {}; g['novAt'] = at
        for key, rows in g['kal'].items(): g['nov'][key] = [[k, max(0, b - 2), min(99, a + random.choice([-5, -3, 0, 1, 3]) + shift), random.randint(3, 97), 0.03] for k, b, a in rows if 1 < a + shift < 97]
    return net
