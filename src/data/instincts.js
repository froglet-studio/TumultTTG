/* ============================================================================
   TUMULT — DATA: CLADE INSTINCTS (2.121, every clade since 2.150)
   ----------------------------------------------------------------------------
   What a clade brings to every pilot of it, beside the basic actions that are
   the human's (Garrett, 2026-12-12: "instincts should be an extension of the
   basic actions that are unique to that species ... and include passives").
   Each clade has two:
   - an ACTION: its own take on a basic action, in T.BASIC with `clade` set.
     Anytime, like the basics, but once a round; cheap, and still the floor,
     never what a mission needs.
   - a PASSIVE: one always-on rule, through the same hooks gear uses
     (T.BOON_HOOKS), so the engine acts on the hook, never on the clade.
   The mission screen lists them under the clade's name, after Human.
   ========================================================================== */
(function (T) {
  const f = (n) => () => n;

  /* ── passives ── `txt` is the rule; `does` is what the log says when it acts ("Rosh's Suckers: …") */
  T.INSTINCTS = {};
  const I = (clade, name, hook, val, txt, does) => (T.INSTINCTS[clade] = { clade, name, hook, val, txt, does });
  const MELEE = { reach: 'melee', n: 1 };
  const ON = true;

  I('jerboa', 'Desert Feet', 'hazardSoft', 1, 'Hazards deal 1 less to you.', 'takes 1 less from the hazard');
  I('hopper', 'Long Legs', 'blinkReach', 1, 'Your Blinks reach 1 further.', 'blinks 1 further');
  I('owl', 'Night Sight', 'keen', 1, 'Your reveals reach 1 further, and Hidden foes beside you are revealed as your turn begins.', 'sees 1 further');
  I('octopus', 'Suckers', 'noPull', ON, 'Nothing can pull you: your suckers hold.', 'holds fast against the pull');
  I('gecko', 'Sticky Toes', 'climb', ON, 'Your steps may take a ledge.', 'climbs the ledge');
  I('axolotl', 'Regrowth', 'autoRevive', 3, 'Once a mission, when you would go down, you rise with 3 hp instead.', 'rises with 3 hp');
  I('eel', 'Live Wire', 'fieldDur', 1, 'Every Field you lay that has rounds lasts 1 round longer.', 'keeps the Field 1 round longer');
  I('flytrap', 'Rooted', 'noPull', ON, 'Nothing can pull you: your roots hold.', 'stays rooted');
  I('cordyceps', 'Spread', 'woundBonus', 1, 'Every Wound you deal is 1 more.', 'adds 1 to the Wound');
  I('tardigrade', 'Unkillable', 'autoRevive', 2, 'Once a mission, when you would go down, you rise with 2 hp instead.', 'rises with 2 hp');
  I('orangutan', 'Strong Arms', 'forceBonus', 1, 'Every push and pull you make moves 1 further.', 'moves it 1 further');
  I('lemur', 'Sunbathe', 'missionStart', { bank: 'T' }, 'You start each mission with 1 Time already banked.', 'starts with 1 Time banked');
  I('mandrill', 'Fangs', 'weapon', MELEE, 'Your melee strikes deal 1 more.', 'hits 1 harder');
  I('lynx', 'Tufted Ears', 'keen', 1, 'Your reveals reach 1 further, and Hidden foes beside you are revealed as your turn begins.', 'hears 1 further');
  I('caracal', 'Spring', 'blinkReach', 1, 'Your Blinks reach 1 further.', 'springs 1 further');
  I('ocelot', 'Rosettes', 'hiddenStart', 1, 'You start each mission Hidden for a round.', 'starts Hidden');
  I('tiger', 'Claws', 'weapon', MELEE, 'Your melee strikes deal 1 more.', 'hits 1 harder');
  I('cheetah', 'Head Start', 'missionStart', { bank: 'AP' }, 'You start each mission with 1 AP already banked.', 'starts with 1 AP banked');
  I('fennec', 'Sand Feet', 'hazardSoft', 1, 'Hazards deal 1 less to you.', 'takes 1 less from the hazard');
  I('fox', 'Sly', 'hiddenStart', 1, 'You start each mission Hidden for a round.', 'starts Hidden');
  I('jackal', 'Scavenger', 'missionStart', { bank: 'M' }, 'You start each mission with 1 Mass already banked.', 'starts with 1 Mass banked');
  I('coyote', 'Trickster', 'missionStart', { bank: 'S' }, 'You start each mission with 1 Space already banked.', 'starts with 1 Space banked');
  I('wolf', 'Pack Hunter', 'spot', 2, 'As your turn begins, the nearest foe within 2 of you is Marked.', 'marks the nearest foe');
  I('hyena', 'Bone Crusher', 'weapon', MELEE, 'Your melee strikes deal 1 more.', 'hits 1 harder');
  I('otter', 'Pocket Stone', 'missionStart', { bank: 'AP' }, 'You start each mission with 1 AP already banked: the stone you keep.', 'starts with 1 AP banked');
  I('badger', 'Thick Skin', 'thornsBonus', 1, 'Every Thorns you gain is 1 more.', 'adds 1 to the Thorns');
  I('red_panda', 'Tree Climber', 'climb', ON, 'Your steps may take a ledge.', 'climbs the ledge');
  I('raccoon', 'Deep Pockets', 'missionStart', { bank: 'C' }, 'You start each mission with 1 Charge already banked.', 'starts with 1 Charge banked');
  I('walrus', 'Blubber', 'shieldBonus', 1, 'Every Shield you gain is 1 more.', 'adds 1 to the Shield');
  I('orca', 'Breach', 'forceBonus', 1, 'Every push and pull you make moves 1 further.', 'moves it 1 further');
  I('narwhal', 'Tusk Sense', 'keen', 1, 'Your reveals reach 1 further, and Hidden foes beside you are revealed as your turn begins.', 'senses 1 further');
  I('yak', 'Shaggy Coat', 'hazardSoft', 1, 'Hazards deal 1 less to you.', 'takes 1 less from the hazard');
  I('bison', 'Mass', 'forceBonus', 1, 'Every push and pull you make moves 1 further.', 'moves it 1 further');
  I('oryx', 'Long Horns', 'thornsBonus', 1, 'Every Thorns you gain is 1 more.', 'adds 1 to the Thorns');
  I('ram', 'Hard Head', 'shieldBonus', 1, 'Every Shield you gain is 1 more.', 'adds 1 to the Shield');
  I('moose', 'Rack', 'forceBonus', 1, 'Every push and pull you make moves 1 further.', 'moves it 1 further');
  I('deer', 'Alert', 'keen', 1, 'Your reveals reach 1 further, and Hidden foes beside you are revealed as your turn begins.', 'sees 1 further');
  I('zebra', 'Stripes', 'hiddenStart', 1, 'You start each mission Hidden for a round.', 'starts Hidden');
  I('mouse', 'Scurry', 'blinkReach', 1, 'Your Blinks reach 1 further.', 'blinks 1 further');
  I('porcupine', 'Quills', 'thornsBonus', 1, 'Every Thorns you gain is 1 more.', 'adds 1 to the Thorns');
  I('hare', 'Quick Start', 'missionStart', { bank: 'AP' }, 'You start each mission with 1 AP already banked.', 'starts with 1 AP banked');
  I('black_hare', 'Night Coat', 'hiddenStart', 1, 'You start each mission Hidden for a round.', 'starts Hidden');
  I('sloth', 'Slow Heart', 'autoRevive', 2, 'Once a mission, when you would go down, you rise with 2 hp instead.', 'rises with 2 hp');
  I('armadillo', 'Armour', 'shieldBonus', 1, 'Every Shield you gain is 1 more.', 'adds 1 to the Shield');
  I('pangolin', 'Scales', 'shieldBonus', 1, 'Every Shield you gain is 1 more.', 'adds 1 to the Shield');
  I('hedgehog', 'Spines', 'thornsBonus', 1, 'Every Thorns you gain is 1 more.', 'adds 1 to the Thorns');
  I('kangaroo', 'Hind Legs', 'forceBonus', 1, 'Every push and pull you make moves 1 further.', 'moves it 1 further');
  I('opossum', 'Play Dead', 'autoRevive', 2, 'Once a mission, when you would go down, you rise with 2 hp instead.', 'gets back up with 2 hp');
  I('platypus', 'Venom Spur', 'woundBonus', 1, 'Every Wound you deal is 1 more.', 'adds 1 to the Wound');
  I('eagle', 'Eagle Eye', 'keen', 1, 'Your reveals reach 1 further, and Hidden foes beside you are revealed as your turn begins.', 'sees 1 further');
  I('kestrel', 'Wind Eye', 'keen', 1, 'Your reveals reach 1 further, and Hidden foes beside you are revealed as your turn begins.', 'sees 1 further');
  I('hawk', 'Hunting Eye', 'spot', 2, 'As your turn begins, the nearest foe within 2 of you is Marked.', 'marks the nearest foe');
  I('crane', 'Grace', 'healBonus', 1, 'Every Heal you give is 1 more.', 'adds 1 to the Heal');
  I('heron', 'Wader', 'hazardSoft', 1, 'Hazards deal 1 less to you.', 'takes 1 less from the hazard');
  I('egret', 'Plumes', 'healBonus', 1, 'Every Heal you give is 1 more.', 'adds 1 to the Heal');
  I('ibis', 'Sacred Bird', 'healBonus', 1, 'Every Heal you give is 1 more.', 'adds 1 to the Heal');
  I('shoebill', 'Bill', 'weapon', MELEE, 'Your melee strikes deal 1 more.', 'hits 1 harder');
  I('flamingo', 'Caustic Feet', 'hazardSoft', 1, 'Hazards deal 1 less to you.', 'takes 1 less from the hazard');
  I('puffin', 'Diver', 'blinkReach', 1, 'Your Blinks reach 1 further.', 'dives 1 further');
  I('pelican', 'Pouch', 'missionStart', { bank: 'O' }, 'You start each mission with 1 Omni already banked.', 'starts with 1 Omni banked');
  I('booby', 'Plunge', 'blinkReach', 1, 'Your Blinks reach 1 further.', 'plunges 1 further');
  I('raven', 'Watcher', 'spot', 2, 'As your turn begins, the nearest foe within 2 of you is Marked.', 'marks the nearest foe');
  I('parrot', 'Mimic', 'missionStart', { bank: 'C' }, 'You start each mission with 1 Charge already banked.', 'starts with 1 Charge banked');
  I('toucan', 'Big Bill', 'weapon', MELEE, 'Your melee strikes deal 1 more.', 'hits 1 harder');
  I('hummingbird', 'Hover Wings', 'blinkReach', 1, 'Your Blinks reach 1 further.', 'darts 1 further');
  I('peacock', 'Display', 'spot', 2, 'As your turn begins, the nearest foe within 2 of you is Marked.', 'marks the nearest foe');
  I('ostrich', 'Kick', 'forceBonus', 1, 'Every push and pull you make moves 1 further.', 'moves it 1 further');
  I('turkey', 'Gobble', 'missionStart', { bank: 'M' }, 'You start each mission with 1 Mass already banked.', 'starts with 1 Mass banked');
  I('chameleon', 'Colour Shift', 'hiddenStart', 1, 'You start each mission Hidden for a round.', 'starts Hidden');
  I('basilisk', 'Water Run', 'hazardSoft', 1, 'Hazards deal 1 less to you.', 'skims over the hazard');
  I('horned_lizard', 'Horns', 'thornsBonus', 1, 'Every Thorns you gain is 1 more.', 'adds 1 to the Thorns');
  I('crocodile', 'Death Roll', 'weapon', MELEE, 'Your melee strikes deal 1 more.', 'hits 1 harder');
  I('tortoise', 'Shell', 'shieldBonus', 1, 'Every Shield you gain is 1 more.', 'adds 1 to the Shield');
  I('newt', 'Toxic Skin', 'thornsBonus', 1, 'Every Thorns you gain is 1 more.', 'adds 1 to the Thorns');
  I('tree_frog', 'Poison Skin', 'woundBonus', 1, 'Every Wound you deal is 1 more.', 'adds 1 to the Wound');
  I('koi', 'Lucky Scales', 'missionStart', { bank: 'O' }, 'You start each mission with 1 Omni already banked.', 'starts with 1 Omni banked');
  I('clownfish', 'Anemone Home', 'shieldBonus', 1, 'Every Shield you gain is 1 more.', 'adds 1 to the Shield');
  I('lionfish', 'Venom Spines', 'woundBonus', 1, 'Every Wound you deal is 1 more.', 'adds 1 to the Wound');
  I('seahorse', 'Tail Grip', 'noPull', ON, 'Nothing can pull you: your tail holds.', 'holds fast against the pull');
  I('snail', 'Coiled Shell', 'shieldBonus', 1, 'Every Shield you gain is 1 more.', 'adds 1 to the Shield');
  I('jellyfish', 'Stingers', 'woundBonus', 1, 'Every Wound you deal is 1 more.', 'adds 1 to the Wound');
  I('lobster', 'Crusher Claw', 'weapon', MELEE, 'Your melee strikes deal 1 more.', 'hits 1 harder');
  I('mantis_shrimp', 'Smasher', 'weapon', MELEE, 'Your melee strikes deal 1 more.', 'hits 1 harder');
  I('beetle', 'Carapace', 'shieldBonus', 1, 'Every Shield you gain is 1 more.', 'adds 1 to the Shield');
  I('butterfly', 'Flutter', 'blinkReach', 1, 'Your Blinks reach 1 further.', 'flutters 1 further');
  I('firefly', 'Glow', 'keen', 1, 'Your reveals reach 1 further, and Hidden foes beside you are revealed as your turn begins.', 'lights 1 further');
  I('mantis', 'Raptor Arms', 'weapon', MELEE, 'Your melee strikes deal 1 more.', 'hits 1 harder');
  I('scorpion', 'Venom', 'woundBonus', 1, 'Every Wound you deal is 1 more.', 'adds 1 to the Wound');

  /** The passives a pilot is born with: one for each of its clades that has one. */
  T.instinctsOf = (h) => [...new Set(h.species || [])].map((sp) => T.INSTINCTS[sp]).filter(Boolean);

  /* ── actions ── each clade's own take on a basic action: anytime, once a round (T.canUseBasic) */
  const A = (clade, n, icon, ap, tgt, fx, txt, el) =>
    T.BASIC.push(Object.assign({ id: 'cl_' + clade, clade, once: true, n, icon, ap, tgt, fx, txt }, el ? { el } : {}));

  A('jerboa', 'Hop', '⤴', 1, 'node_move', [{ v: 'move', n: f(2), climb: true }], 'Hop 2; a step may take a ledge.');
  A('hopper', 'Spring', '↟', 1, 'node_tele', [{ v: 'blink', reach: f(2) }], 'Jump to a free space within 2.');
  A('owl', 'Silent Swoop', '🪶', 2, 'foe_melee', [{ v: 'strike', kind: 'melee', dmg: f(2) }, { v: 'weaken', val: f(1), dur: f(1) }], '2 damage to an adjacent foe, and it is Weakened 1 this round.');
  A('octopus', 'Ink Cloud', '☁', 2, 'self', [{ v: 'hidden', dur: f(1) }, { v: 'weaken', val: 1, dur: 1, area: 'adj' }], 'You are Hidden until your next turn, and every foe beside you is Weakened 1.');
  A('gecko', 'Tail Drop', '〰', 1, 'node_move', [{ v: 'decoy', dur: f(1), here: true }, { v: 'move', n: f(1) }], 'Leave a decoy where you stand and step 1.');
  A('axolotl', 'Regrow', '✚', 1, 'self', [{ v: 'heal', n: f(2) }], 'Heal 2.');
  A('eel', 'Jolt', 'ϟ', 0, 'foe_melee', [{ v: 'strike', kind: 'melee', dmg: f(2) }, { v: 'weaken', val: f(1), dur: f(1) }], 'Channel Charge: 2 damage to an adjacent foe, and it is Weakened 1 this round.', 'C');
  A('flytrap', 'Snap Shut', '⊓', 2, 'foe_melee', [{ v: 'strike', kind: 'melee', dmg: f(1) }, { v: 'anchor', who: 'foe', dur: f(1) }], '1 damage to an adjacent foe, and it is Anchored 1.');
  A('cordyceps', 'Spore', '✳', 1, 'foe_r2', [{ v: 'wound', n: f(1), kind: 'venom' }], 'Wound a foe up to 2 nodes away 1.');
  A('tardigrade', 'Endure', '◉', 1, 'self', [{ v: 'cleanse' }, { v: 'heal', n: f(1) }], 'Shake off what ails you, and heal 1.');
  A('orangutan', 'Swing', '⌒', 1, 'node_move', [{ v: 'move', n: f(2), ignoreFoes: true, climb: true }], 'Swing 2, over foes and up ledges.');
  A('lemur', 'Troop Call', '↗', 1, 'ally_move', [{ v: 'guide', n: f(1) }], 'Call your ally: Guide them 1, now, wherever they are.');
  A('mandrill', 'Bare Teeth', '☠', 1, 'self', [{ v: 'weaken', val: 1, dur: 1, area: 'adj' }], 'Every foe beside you is Weakened 1 this round.');
  A('lynx', 'Pounce', '⤵', 2, 'node_tele', [{ v: 'blink', reach: f(2), dest: 'adjTarget' }, { v: 'strike', kind: 'melee', dmg: f(1) }], 'Leap beside a foe within 2 and strike it for 1.');
  A('caracal', 'Ear Flick', '◠', 1, 'self', [{ v: 'reveal', radius: f(2), dur: f(1) }], 'Reveal everything within 2 of you.');
  A('ocelot', 'Stalk', '⋯', 2, 'node_move', [{ v: 'move', n: f(1) }, { v: 'hidden', dur: f(1) }], 'Step 1, and you are Hidden until your next turn.');
  A('tiger', 'Maul', '⚔', 2, 'foe_melee', [{ v: 'strike', kind: 'melee', dmg: f(3) }], '3 damage to an adjacent foe.');
  A('cheetah', 'Dash', '»', 1, 'node_move', [{ v: 'move', n: f(3), exact: true }], 'Run exactly 3.');
  A('fennec', 'Dig In', '⌄', 1, 'self', [{ v: 'hazardImmune', dur: 1 }, { v: 'shield', val: f(1), dur: f(1) }], 'Hazards cannot hurt you this round, and Shield 1 until your next turn.');
  A('fox', 'Feint', '◌', 1, 'node_adj', [{ v: 'decoy', dur: f(1) }], 'Set a decoy on a free space beside you.');
  A('jackal', 'Nip', '⚔', 1, 'foe_melee', [{ v: 'strike', kind: 'melee', dmg: f(3), ifFlanked: true, elseVal: f(1) }], '1 damage to an adjacent foe; 3 if it is Flanked.');
  A('coyote', 'Howl', '♪', 2, 'party', [{ v: 'empower', val: f(1), uses: 1, dur: 1, party: true }], 'Your next strike, and every ally’s, deals 1 more this round.');
  A('wolf', 'Harry', '⇉', 1, 'foe_melee', [{ v: 'force', kind: 'push', n: f(1) }, { v: 'mark' }], 'Push an adjacent foe 1, and it is Marked.');
  A('hyena', 'Crunch', '⚔', 2, 'foe_melee', [{ v: 'strike', kind: 'melee', dmg: f(2), pierce: true }], '2 damage to an adjacent foe, through its Shield.');
  A('otter', 'Crack Open', '⚙', 1, 'node_adj', [{ v: 'interact', range: f(1) }], 'Interact with an adjacent objective for 1 AP.');
  A('badger', 'Fearless', '✊', 1, 'self', [{ v: 'cleanse' }, { v: 'thorns', val: f(1), dur: f(1) }], 'Shake off what ails you, and Thorns 1 until your next turn.');
  A('red_panda', 'Stand Tall', '↦', 1, 'foe_melee', [{ v: 'force', kind: 'push', n: f(1) }], 'Push an adjacent foe 1, for 1 AP.');
  A('raccoon', 'Rummage', '↻', 1, 'self', [{ v: 'reroll', n: f(1) }], 'Reroll 1 banked die.');
  A('walrus', 'Haul Out', '⇐', 2, 'foe_r2', [{ v: 'force', kind: 'pull', n: f(1) }], 'Pull a foe up to 2 nodes away 1 toward you.');
  A('orca', 'Breach', '≈', 2, 'foe_melee', [{ v: 'strike', kind: 'melee', dmg: f(2) }, { v: 'force', kind: 'push', n: f(1) }], '2 damage to an adjacent foe, and push it 1.');
  A('narwhal', 'Tusk', '↣', 2, 'foe_los', [{ v: 'strike', kind: 'los', dmg: f(2) }], '2 damage to a foe in line of sight.');
  A('yak', 'Shoulder Through', '⇒', 2, 'node_move', [{ v: 'move', n: f(1), ignoreFoes: true }, { v: 'shield', val: f(1), dur: f(1) }], 'Push through 1, over foes, and Shield 1 until your next turn.');
  A('bison', 'Trample', '⁂', 2, 'foe_adj_all', [{ v: 'strike', kind: 'area', dmg: f(1) }], '1 damage to every foe beside you.');
  A('oryx', 'Horn Guard', '⋀', 1, 'self', [{ v: 'shield', val: f(1), dur: f(1) }, { v: 'thorns', val: f(1), dur: f(1) }], 'Shield 1 and Thorns 1 until your next turn.');
  A('ram', 'Headbutt', '⊳', 2, 'foe_melee', [{ v: 'strike', kind: 'melee', dmg: f(1) }, { v: 'force', kind: 'push', n: f(2) }], '1 damage to an adjacent foe, and push it 2.');
  A('moose', 'Antler Sweep', '⋎', 2, 'foe_adj_all', [{ v: 'force', kind: 'push', n: f(1), area: true }], 'Push every foe beside you 1.');
  A('deer', 'Bound', '⤴', 1, 'node_move', [{ v: 'move', n: f(2) }, { v: 'reveal', radius: f(1), dur: f(1) }], 'Bound 2, and see everything beside where you land.');
  A('zebra', 'Kick Back', '↤', 1, 'foe_melee', [{ v: 'force', kind: 'push', n: f(2) }], 'Push an adjacent foe 2.');
  A('mouse', 'Slip By', '⇢', 1, 'node_move', [{ v: 'move', n: f(2), ignoreFoes: true }], 'Scurry 2, past foes.');
  A('porcupine', 'Raise Quills', '✶', 1, 'self', [{ v: 'thorns', val: f(2), dur: f(1) }], 'Thorns 2 until your next turn.');
  A('hare', 'Sprint', '»', 1, 'node_move', [{ v: 'move', n: f(3) }], 'Run 3.');
  A('black_hare', 'Vanish', '◐', 1, 'self', [{ v: 'hidden', dur: f(1) }], 'Hidden until your next turn.');
  A('sloth', 'Hang On', '⊥', 1, 'self', [{ v: 'anchor', who: 'self', dur: 1 }, { v: 'heal', n: f(1) }], 'Anchor yourself this round, and heal 1.');
  A('armadillo', 'Roll Up', '◍', 1, 'self', [{ v: 'shield', val: f(2), dur: f(1) }], 'Shield 2 until your next turn.');
  A('pangolin', 'Curl', '◎', 1, 'self', [{ v: 'shield', val: f(1), dur: f(1) }, { v: 'anchor', who: 'self', dur: 1 }], 'Shield 1 until your next turn; nothing can move you this round.');
  A('hedgehog', 'Bristle', '✷', 1, 'self', [{ v: 'shield', val: f(1), dur: f(1) }, { v: 'thorns', val: f(1), dur: f(1) }], 'Curl up: Shield 1 and Thorns 1 until your next turn.');
  A('kangaroo', 'Pouch Carry', '⇡', 1, 'ally_adj_move', [{ v: 'guide', n: f(3) }], 'Carry an adjacent ally: Guide them 3, now.');
  A('opossum', 'Feign', '⌓', 1, 'self', [{ v: 'hidden', dur: f(1) }, { v: 'heal', n: f(1) }], 'Play dead: Hidden until your next turn, and heal 1.');
  A('platypus', 'Spur', '⌁', 1, 'foe_melee', [{ v: 'wound', n: f(2), kind: 'venom' }], 'Wound an adjacent foe 2.');
  A('eagle', 'Stoop', '⇓', 2, 'node_tele', [{ v: 'blink', reach: f(3), dest: 'adjTarget' }, { v: 'strike', kind: 'melee', dmg: f(2) }], 'Drop beside a foe within 3 and strike it for 2.');
  A('kestrel', 'Hang on the Wind', '≈', 1, 'self', [{ v: 'hover', dur: f(1) }, { v: 'reveal', radius: f(1), dur: f(1) }], 'Hover until your next turn and reveal everything within 1 of you.');
  A('hawk', 'Keen Eye', '◎', 1, 'foe_r3', [{ v: 'mark' }], 'Mark a foe up to 3 nodes away, for 1 AP.');
  A('crane', 'Poise', '⌇', 1, 'self', [{ v: 'shield', val: f(1), dur: f(1) }, { v: 'haste', n: f(1) }], 'Shield 1 until your next turn, and Haste: your track slides 1 extra column.');
  A('heron', 'Spear', '↘', 2, 'foe_r2', [{ v: 'strike', kind: 'any', dmg: f(2) }], '2 damage to a foe up to 2 nodes away.');
  A('egret', 'Stir Up', '⋰', 1, 'foe_melee', [{ v: 'force', kind: 'push', n: f(1) }, { v: 'weaken', val: f(1), dur: f(1) }], 'Push an adjacent foe 1, and it is Weakened 1 this round.');
  A('ibis', 'Probe', '⚙', 2, 'node_r2', [{ v: 'interact', range: f(2) }], 'Interact with an objective up to 2 nodes away (not up a ledge from below).');
  A('shoebill', 'Stare', '◉', 1, 'foe_r2', [{ v: 'weaken', val: f(1), dur: f(1) }], 'A foe up to 2 nodes away is Weakened 1 this round.');
  A('flamingo', 'Wade', '≋', 1, 'node_move', [{ v: 'hazardImmune', dur: 1 }, { v: 'move', n: f(1) }], 'Hazards cannot hurt you this round; step 1.');
  A('puffin', 'Dive', '⇣', 1, 'node_tele', [{ v: 'blink', reach: f(2) }, { v: 'hidden', dur: f(1) }], 'Dive to a free space within 2, and stay Hidden until your next turn.');
  A('pelican', 'Scoop', '⊍', 1, 'ally_adj', [{ v: 'heal', n: f(2), target: 'ally' }], 'Heal an adjacent ally 2.');
  A('booby', 'Plunge', '⇓', 2, 'node_tele', [{ v: 'blink', reach: f(2), dest: 'adjTarget' }, { v: 'force', kind: 'push', n: f(1) }], 'Drop beside a foe within 2 and push it 1.');
  A('raven', 'Mob', '◎', 1, 'foe_r2', [{ v: 'mark' }], 'Mark a foe up to 2 nodes away, for 1 AP.');
  A('parrot', 'Mimic', '❝', 1, 'ally_adj', [{ v: 'mint', face: 'AP', n: f(1), target: 'ally' }], 'Give an adjacent ally 1 AP to spend this round.');
  A('toucan', 'Bill Jab', '⚔', 1, 'foe_r2', [{ v: 'strike', kind: 'any', dmg: f(1) }], '1 damage to a foe up to 2 nodes away.');
  A('hummingbird', 'Hover', '✦', 1, 'self', [{ v: 'hover', dur: f(1) }], 'Hover until your next turn: over ground, hazards and ledges.');
  A('peacock', 'Fan Out', '❋', 1, 'self', [{ v: 'decoy', dur: f(1), here: true }, { v: 'shield', val: f(1), dur: f(1) }], 'A decoy on your space draws the foes, and Shield 1 until your next turn.');
  A('ostrich', 'Kick', '⚔', 2, 'foe_melee', [{ v: 'strike', kind: 'melee', dmg: f(2) }, { v: 'force', kind: 'push', n: f(1) }], '2 damage to an adjacent foe, and push it 1.');
  A('turkey', 'Strut', '⇢', 1, 'node_move', [{ v: 'move', n: f(1) }, { v: 'shield', val: f(1), dur: f(1) }], 'Step 1, and Shield 1 until your next turn.');
  A('chameleon', 'Tongue', '↜', 2, 'foe_r2', [{ v: 'force', kind: 'pull', n: f(1) }, { v: 'strike', kind: 'any', dmg: f(1) }], 'Pull a foe up to 2 nodes away 1, and 1 damage to it.');
  A('basilisk', 'Run on Water', '≈', 1, 'node_move', [{ v: 'hazardImmune', dur: 1 }, { v: 'move', n: f(2) }], 'Hazards cannot hurt you this round; run 2.');
  A('horned_lizard', 'Blood Squirt', '✹', 1, 'foe_r2', [{ v: 'weaken', val: f(1), dur: f(1) }, { v: 'strike', kind: 'any', dmg: f(1) }], '1 damage to a foe up to 2 nodes away, and it is Weakened 1 this round.');
  A('crocodile', 'Lurk', '⌒', 2, 'foe_melee', [{ v: 'strike', kind: 'melee', dmg: f(2) }, { v: 'anchor', who: 'foe', dur: f(1) }], '2 damage to an adjacent foe, and it is Anchored 1.');
  A('tortoise', 'Withdraw', '⬢', 1, 'self', [{ v: 'shield', val: f(2), dur: f(1) }], 'Into the shell: Shield 2 until your next turn.');
  A('newt', 'Regenerate', '✚', 1, 'self', [{ v: 'heal', n: f(1) }, { v: 'shield', val: f(1), dur: f(1) }], 'Heal 1, and Shield 1 until your next turn.');
  A('tree_frog', 'Sticky Leap', '⤴', 1, 'node_tele', [{ v: 'blink', reach: f(2) }, { v: 'anchor', who: 'self', dur: 1 }], 'Leap to a free space within 2 and stick there: nothing can move you this round.');
  A('koi', 'Swim Up', '⇡', 1, 'node_move', [{ v: 'move', n: f(1), climb: true }, { v: 'reroll', n: f(1) }], 'Swim 1, up a ledge if you like, and reroll 1 banked die.');
  A('clownfish', 'Nestle', '❀', 1, 'ally_adj', [{ v: 'heal', n: f(1), target: 'ally' }, { v: 'shield', val: f(1), dur: f(1) }], 'Heal an adjacent ally 1, and Shield 1 until your next turn.');
  A('lionfish', 'Fan Spines', '✺', 2, 'foe_adj_all', [{ v: 'wound', n: f(1), kind: 'venom', area: 'nodeArea', radius: 1 }], 'Wound every foe beside you 1.');
  A('seahorse', 'Tail Hold', '§', 1, 'ally_adj', [{ v: 'empower', val: f(1), uses: 1, dur: 1, target: 'ally' }], 'An adjacent ally’s next strike this round deals 1 more.');
  A('snail', 'Slime Trail', '∽', 1, 'node_move', [{ v: 'move', n: f(1) }, { v: 'hazardImmune', dur: 1 }], 'Step 1, and hazards cannot hurt you this round.');
  A('jellyfish', 'Sting', '⌁', 1, 'foe_melee', [{ v: 'wound', n: f(1), kind: 'venom' }, { v: 'weaken', val: f(1), dur: f(1) }], 'Wound an adjacent foe 1, and it is Weakened 1 this round.');
  A('lobster', 'Pinch', '⚔', 1, 'foe_melee', [{ v: 'strike', kind: 'melee', dmg: f(1) }, { v: 'anchor', who: 'foe', dur: f(1) }], '1 damage to an adjacent foe, and it is Anchored 1.');
  A('mantis_shrimp', 'Club', '⚔', 2, 'foe_melee', [{ v: 'strike', kind: 'melee', dmg: f(3) }], 'Club an adjacent foe for 3.');
  A('beetle', 'Shell Up', '⬣', 1, 'self', [{ v: 'shield', val: f(1), dur: f(1) }, { v: 'hazardImmune', dur: 1 }], 'Shield 1 until your next turn, and hazards cannot hurt you this round.');
  A('butterfly', 'Flit', '❦', 1, 'node_tele', [{ v: 'blink', reach: f(2) }], 'Flutter to a free space within 2.');
  A('firefly', 'Flash', '✧', 1, 'self', [{ v: 'reveal', radius: f(1), dur: f(1) }, { v: 'weaken', val: 1, dur: 1, area: 'adj' }], 'Reveal everything beside you, and every foe beside you is Weakened 1 this round.');
  A('mantis', 'Strike Fast', '⚔', 1, 'foe_melee', [{ v: 'strike', kind: 'melee', dmg: f(2) }], '2 damage to an adjacent foe, for 1 AP.');
  A('scorpion', 'Tail Sting', '⌁', 2, 'foe_melee', [{ v: 'strike', kind: 'melee', dmg: f(1) }, { v: 'wound', n: f(2), kind: 'venom' }], '1 damage to an adjacent foe, and Wound it 2.');

  T.BASIC_BY = {};
  T.BASIC.forEach((b) => (T.BASIC_BY[b.id] = b));
  /** A clade's own action, or null. */
  T.cladeAction = (clade) => T.BASIC_BY['cl_' + clade] || null;
})(typeof window !== 'undefined' ? (window.T = window.T || {}) : (global.T = global.T || {}));
