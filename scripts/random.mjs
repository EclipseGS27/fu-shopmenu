import { MODULE_ID, esc, level, num, partyCharacters } from './util.mjs';
import { DEFAULTS, SHOP_KINDS } from './merchant.mjs';
import { restock } from './generate.mjs';

/**
 * Random shops: a settlement size decides which kinds of shop are likely and how much rare stock it carries; the
 * shop's kind, name, greeting, prices and services are rolled, then Restock fills it from Project FU's compendiums
 * by the usual rules (every basic item it deals in, rare items up to the level's price ceiling).
 */

export const SETTLEMENTS = {
	hamlet: { label: 'Hamlet or camp', kinds: { general: 6, inn: 3, alchemist: 1 }, rare: [0, 2], inn: [5, 15], dl: [7, 10], sale: 0.1 },
	village: { label: 'Village', kinds: { general: 5, inn: 3, weapons: 2, alchemist: 2, armor: 1 }, rare: [2, 4], inn: [10, 20], dl: [8, 11], sale: 0.15 },
	town: { label: 'Town', kinds: { general: 3, weapons: 3, armor: 3, inn: 2, alchemist: 2, accessories: 2, magic: 1 }, rare: [4, 8], inn: [15, 30], dl: [9, 12], sale: 0.2 },
	city: { label: 'City', kinds: { general: 2, weapons: 3, armor: 3, accessories: 3, magic: 3, alchemist: 2, inn: 2 }, rare: [8, 14], inn: [25, 50], dl: [10, 13], sale: 0.2 },
	capital: { label: 'Capital or trade hub', kinds: { weapons: 3, armor: 3, accessories: 3, magic: 3, general: 1, alchemist: 2, inn: 2 }, rare: [12, 20], inn: [40, 80], dl: [11, 14], sale: 0.25 },
};

const NAMES = {
	general: [['The', 'Wandering', 'Sundry'], ['Copper', 'Lantern', 'Trading Post'], ['Mossy', 'Barrel', 'Goods'], ['Old', 'Crossroads', 'Store'], ['Honest', 'Scale', 'Supplies']],
	weapons: [['The', 'Rusty', 'Anvil'], ['Ember', 'Forge', 'Arms'], ['Twin', 'Blades', 'Smithy'], ['Iron', 'Oath', 'Armory'], ['Red', 'Hammer', 'Forge']],
	armor: [['Steel', 'Shell', 'Armorer'], ['The', 'Stout', 'Bulwark'], ['Oakheart', 'Plate', 'and Mail'], ['Silver', 'Buckler', 'Outfitters'], ['Bastion', 'Hide', 'Works']],
	accessories: [['Moonlit', 'Charm', 'Jewelers'], ['The', 'Glass', 'Locket'], ['Starfall', 'Trinket', 'Shop'], ['Gilded', 'Ring', 'Boutique'], ['Seven', 'Gems', 'Emporium']],
	magic: [['The', 'Whispering', 'Grimoire'], ['Azure', 'Rune', 'Curios'], ['Arcane', 'Lantern', 'Emporium'], ['Mistveil', 'Wand', 'Shop'], ['Owl', 'and Orb', 'Magicka']],
	alchemist: [['Bubbling', 'Cauldron', 'Remedies'], ['The', 'Green', 'Alembic'], ['Thistle', 'Tonic', 'Apothecary'], ['Cinder', 'Flask', 'Alchemy'], ['Willow', 'Root', 'Herbalist']],
	inn: [['The', 'Sleeping', 'Wyvern'], ['Hearth', 'and Kettle', 'Inn'], ['The', 'Lucky', 'Lantern'], ['Wayfarer', 'Rest', 'Tavern'], ['The', 'Golden', 'Mug']],
};

const GREETINGS = {
	general: ['Welcome, travelers! A bit of everything, and fair prices.', 'Need rope? Rations? A lantern? You came to the right place.', 'Take your time, look around. Mind the barrels.'],
	weapons: ['Fresh from the forge. Mind the edges.', 'Looking for something sharp? You found it.', 'Every blade here is tested on the training dummy out back.'],
	armor: ['A good shield outlasts a good sword. Have a look.', 'Plate, mail, leather. Let me take your measurements.', 'Nobody walks out of here less protected than they walked in.'],
	accessories: ['Every trinket here has a story, and some have a spell.', 'Ah, a discerning eye. Let me show you the good case.', 'Rings, charms, amulets. Fit for heroes and nobles alike.'],
	magic: ['Careful, some of these bite. Welcome to my shop.', 'The arcane is not for the faint of heart... nor of purse.', 'Wands, staves, and things best not named aloud. Browse freely.'],
	alchemist: ['Restock your supplies? Tonics, elixirs, remedies, all brewed today.', 'Don\'t mind the smell. It means it works.', 'Running low on Inventory Points? I can help with that.'],
	inn: ['Warm beds and hot stew. Rest your weary bones.', 'A room for the night? The fire is already going.', 'Welcome, welcome! Sit, eat, sleep. Stories are free.'],
};

const rand = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function weighted(map) {
	const entries = Object.entries(map);
	let r = Math.random() * entries.reduce((s, [, w]) => s + w, 0);
	for (const [k, w] of entries) if ((r -= w) <= 0) return k;
	return entries[0][0];
}

export function partyLevel() {
	const chars = partyCharacters();
	return chars.length ? Math.round(chars.reduce((s, a) => s + level(a), 0) / chars.length) : DEFAULTS.level;
}

/** Roll a shop for a settlement: its kind, name and setup */
export function rollShop({ settlement = 'town', kind = '', lvl = partyLevel() } = {}) {
	const st = SETTLEMENTS[settlement] ?? SETTLEMENTS.town;
	const k = SHOP_KINDS[kind] ? kind : weighted(st.kinds);
	const name = pick(NAMES[k] ?? NAMES.general).join(' ');
	const sale = Math.random() < st.sale;
	const config = {
		...DEFAULTS,
		kind: k,
		greeting: pick(GREETINGS[k] ?? GREETINGS.general),
		discount: sale ? pick([5, 10, 10, 15]) : 0,
		sellRate: pick([40, 50, 50, 50, 60]),
		negotiateDL: rand(st.dl[0], st.dl[1]),
		level: Math.max(1, num(lvl, DEFAULTS.level)),
		stockSize: Math.max(1, rand(st.rare[0], st.rare[1])),
		innPrice: k === 'inn' || (k === 'general' && settlement === 'hamlet') ? rand(st.inn[0], st.inn[1]) : 0,
		ipRefill: ['general', 'alchemist', 'inn'].includes(k) || settlement === 'capital',
		limited: settlement === 'hamlet' || settlement === 'village',
	};
	return { name, config, settlement, sale };
}

/** Re-roll an existing merchant (keeps its name unless asked) and restock it */
export async function randomizeMerchant(merchant, opts = {}) {
	if (!game.user.isGM) return;
	const r = rollShop(opts);
	r.config.open = !!merchant.getFlag(MODULE_ID, 'config')?.open;
	await merchant.setFlag(MODULE_ID, 'config', r.config);
	if (opts.rename) await merchant.update({ name: r.name });
	await restock(merchant, { level: r.config.level, size: r.config.stockSize });
	return r;
}

/** Make a brand-new merchant (a Project FU stash with Merchant on) and stock it */
export async function createRandomShop(opts = {}) {
	if (!game.user.isGM) return null;
	const r = rollShop(opts);
	const actor = await Actor.create({ name: r.name, type: 'stash', img: 'icons/environment/settlement/market-stall.webp', system: { merchant: true } });
	if (!actor) return null;
	await actor.setFlag(MODULE_ID, 'config', r.config);
	await restock(actor, { level: r.config.level, size: r.config.stockSize });
	ui.notifications.info(`${actor.name} (${SHOP_KINDS[r.config.kind]}) is ready.`);
	return actor;
}

/** GM dialog: settlement, kind and level, then roll */
export async function randomShopDialog(merchant = null) {
	const D = foundry.applications.api.DialogV2;
	const opt = (map, sel, any) => `${any ? `<option value="">${any}</option>` : ''}${Object.entries(map)
		.map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(typeof v === 'string' ? v : v.label)}</option>`)
		.join('')}`;
	const content = `<div class="fush-random">
		<p>${merchant ? `Re-roll <b>${esc(merchant.name)}</b>: its kind, greeting, prices and services, then restock it.` : 'Make a new merchant and stock it.'} Basic gear is always on sale; the size of the settlement decides which shops are likely and how many rare items they carry, up to the party level's price ceiling.</p>
		<label>Settlement <select name="settlement">${opt(SETTLEMENTS, 'town')}</select></label>
		<label>Kind of shop <select name="kind">${opt(SHOP_KINDS, '', 'Roll for it')}</select></label>
		<label>Level <input type="number" name="lvl" min="1" max="60" value="${partyLevel()}"></label>
		${merchant ? '<label class="chk"><input type="checkbox" name="rename"> Give it a new name too</label>' : ''}
	</div>`;
	const res = await D.prompt({
		window: { title: merchant ? 'Randomize shop' : 'New random shop', icon: 'fa-solid fa-dice' },
		content,
		classes: ['fush-dialog'],
		ok: { label: 'Roll', icon: 'fa-solid fa-dice', callback: (ev, button) => new foundry.applications.ux.FormDataExtended(button.form).object },
		rejectClose: false,
	});
	if (!res) return null;
	const opts = { settlement: res.settlement, kind: res.kind, lvl: num(res.lvl, partyLevel()), rename: !!res.rename };
	return merchant ? randomizeMerchant(merchant, opts) : createRandomShop(opts);
}
