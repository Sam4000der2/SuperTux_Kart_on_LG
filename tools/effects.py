"""Bake the supplied STK effect settings into the TV build, in metres and seconds."""
from xml.etree import ElementTree


def particle_settings(folder):
    result = {}
    for name in ('skid2', 'smoke_brown', 'explosion_low', 'nitro-smoke', 'confetti', 'gfx_bubble_a'):
        spec = ElementTree.parse(folder / (name + '.xml'))
        size, life, velocity = (spec.find(k) for k in ('size', 'lifetime', 'velocity'))
        result[name] = dict(
            life=float(life.attrib['max']) / 1000,
            size=float(size.attrib['max']),
            rise=float(velocity.attrib['y']) * 1000,
            speed=abs(float(velocity.attrib['z'])) * 1000
        )
    return result
