// Everything you read: the broker, the news, Captain Renn's log, the crew, and how it ends.
import { CREW, type Campaign, type CargoId, type CrewId, type Favour, type Morning } from "./campaign.ts";
import type { SeaId } from "./sea.ts";

/** The broker, before each night. */
export const BROKER: Record<SeaId, readonly string[]> = {
  strait: [
    "“Simple job. Out, load, home. Try not to be interesting.”",
    "“South this time, and two patrols. Somebody’s been asking about last night.”",
    "“They’ve put someone new in charge out there. Renn. She used to hunt submarines.”",
    "“Two buyers tonight, half each. Don’t ask why they won’t meet.”",
    "“This one’s nervous and won’t stop moving. Meet her where she’ll be, not where she is.”",
    "“Full moon. I’d stay home. You can’t afford to, of course.”",
    "“The forecast is terrible. I mean that as good news.”",
    "“Last night in the Strait. Then the bank wants its money, and I want a holiday.”",
  ],
  shallows: [
    "“Welcome to the Shallows. Half of it is sea, half the time. Mind which half.”",
    "“There’s a regatta of herring boats out there. Nobody can count them. Be one of them.”",
    "“Low water at the worst moment. Somebody up there doesn’t like you.”",
    "“Two buyers and one tide. I’m told it can be done. I’m told a lot of things.”",
    "“She drifts with the current and won’t anchor. Says anchors are for people with addresses.”",
    "“Harbour police have a new boat. They’re very proud of it. Keep away from it.”",
    "“Spring tide. The banks come right out of the water. Locals have picnics on them.”",
    "“One more, and you’re out past the last buoy. I hear it’s cold up there. Buy a hat.”",
  ],
  ice: [
    "“No clouds in the Ice. There are icebergs. Stand next to one. Not that close.”",
    "“If you break ice, they can follow the break. So don’t, or be quick.”",
    "“They’ve brought an icebreaker. I didn’t know they had an icebreaker.”",
    "“Two buyers, both called Nils. Don’t mix them up. They don’t speak.”",
    "“The ice is moving tonight. So is she. So are you. What could go wrong?”",
    "“Northern lights. People pay good money to see that. You’ll be paying too.”",
    "“Forty below. The phone hurts to hold, so I’ll be quick. Good luck.”",
    "“Last one up here. After this you turn south, and it stops being a job.”",
  ],
  ring: [
    "“They’ve closed the Ring round Port Sel. There are things in the air now. Look up.”",
    "“The price went up again. That’s how you know it’s bad.”",
    "“Three hands out tonight, and one of them is mine.”",
    "“The long way round, in a storm. I wouldn’t ask, but I’m asking.”",
    "“I’m hearing odd things about your Captain Renn. Asked for leave. Didn’t get it.”",
    "“Everyone is watching tonight. I mean it. It’s on television.”",
    "“If I stop answering this phone, it was a pleasure. Mostly.”",
    "“Port Sel. The harbour itself. Nobody’s done it in a year. You’ve read the sky this long.”",
  ],
};
/** What is new on the chart, the first time it matters. */
export const NEW: Partial<Record<SeaId, readonly string[]>> = {
  shallows: ["New: sandbanks. Cross while the tide is in. Slide the time to watch them dry out; arrows show where the water’s going.", "New: a crowd of boats hides a dark ship from everyone."],
  ice: ["New: no cloud. Pass close beside icebergs to hide, without touching the white.", "New: pack ice. It slows you, and patrols follow the break you leave."],
  ring: ["New: a drone. It sees through cloud and calls the nearest patrol. Time your way past it."],
};

/** The morning papers, by sea and by what you carried. */
const NEWS: Record<SeaId, Record<CargoId, readonly string[]>> = {
  strait: {
    medicine: ["Clinic in Port Sel reopens after eleven weeks. Nobody will say how.", "Port Sel doctor thanks “whoever is out there” on local radio.", "Insulin back on three pharmacy shelves. Ministry calls it “old stock”.", "Blockade office denies that boats are getting through. A boat got through.", "School in Port Sel opens its doors. Forty children, two teachers.", "Fishing crews won’t report lights at sea. “We saw the moon,” says one.", "Hospital keeps its generators running through the storm.", "New mural on the Port Sel harbour wall: a tanker with no name."],
    crude: ["Fuel prices steady despite blockade. Inspectors call it “a mystery”.", "Port Sel’s buses run again, on Tuesdays.", "Power cuts shortened to six hours. Bakeries open before dawn.", "Two companies bid for the same unmarked oil. Both deny it.", "Blockade “working as intended”, says minister, from a warm room.", "Heating oil on sale from a garage in Port Sel, at three times the price.", "Tanker seen in the storm. Then not seen.", "Somebody is getting rich in the Strait. Somebody always does."],
    crates: ["Shelling heard north of Port Sel. New weapons, officials say.", "Truce talks postponed. Neither side will say what changed.", "Bridge at Anselm destroyed overnight. Crossing closed.", "Port Sel clinic treats thirty-one. It has beds for twelve.", "“They have rockets now,” says a farmer. Nobody asks who “they” are.", "Two villages emptied. The road south is full of prams.", "Storm hides a night of fighting. Morning shows it.", "Blockade extended by a year, because of weapons coming in by sea."],
    grain: ["Bread back in Port Sel. The queue applauded.", "Ministry reports record harvest. There has been no harvest."],
    parts: ["Port Sel waterworks running at half strength. Yesterday it was nothing.", "Mystery pumps arrive without a manual. Engineers “delighted anyway”."],
    people: ["Eleven people ask for asylum in Belmar. They won’t say how they came.", "Family reunited on Belmar pier after fourteen months."],
    cash: ["Three officials resign in one morning. All three have new cars.", "Bank in Belmar takes a large deposit from a man with no name."],
    empty: ["Patrols chase tanker all night. Tanker was empty. Patrols “not embarrassed”.", "Second ship slips through the Strait while everyone watched the first."],
  },
  shallows: {
    medicine: ["A vaccine fridge turns up on a sandbank. Port Sel sends a cart.", "Port Sel’s midwife has gloves again. She’s wearing two pairs."],
    crude: ["Low Haven ferry runs on fuel it can’t explain.", "Harbour lights back on in Port Sel. People went down to look."],
    crates: ["Fishing village evacuated after night of explosions.", "A boy finds a shell on the beach. He thought it was a bottle."],
    grain: ["Port Sel opens a second bakery. It’s the first one’s brother.", "Rats return to the Port Sel docks. “A good sign,” says the harbourmaster."],
    parts: ["Tram number four runs the length of Port Sel. Nobody paid. Nobody minded.", "Power station borrows a pump from “a friend at sea”."],
    people: ["Low Haven school gets nine new pupils overnight.", "A violinist who was reported dead plays in Low Haven."],
    cash: ["Harbour police buy a second new boat.", "Judge in the smuggling case takes up sailing."],
    empty: ["Harbour police board empty tanker, search it for five hours, find a cat.", "Regatta disrupted by a tanker going nowhere, slowly."],
  },
  ice: {
    medicine: ["Port Sel hospital does its first operation since spring.", "“Somebody up there is stubborn,” says Port Sel doctor."],
    crude: ["Port Sel gets heat for two hours a night. People sleep in shifts.", "Oil price falls a little. Nobody can think why."],
    crates: ["Front line moves four streets. Two hundred dead.", "Ceasefire broken by a weapon neither side had last week."],
    grain: ["Port Sel bakes a cake. It’s small. It’s in the newspaper anyway.", "Soup kitchen closes for lack of customers."],
    parts: ["Snowplough seen in Port Sel. Children chase it for a mile.", "Lift at Port Sel hospital works again. Patients ride it for fun."],
    people: ["Kaldvik church hall full. Kaldvik brings blankets.", "Old man walks into Kaldvik with a dog, and a map drawn from memory."],
    cash: ["Blockade budget doubles. Blockade does not.", "Minister’s brother wins contract to repair the icebreaker."],
    empty: ["Icebreaker spends nine hours chasing empty ship in a circle.", "“We nearly had them,” says Navy, of a ship with nothing on it."],
  },
  ring: {
    medicine: ["Port Sel clinic puts up a sign: WE ARE OPEN. Somebody has drawn a ship under it.", "Blockade “costs lives”, says a naval officer, who asks not to be named."],
    crude: ["Lights seen in Port Sel from forty miles out.", "Port Sel radio plays all night. It’s the generator that’s new."],
    crates: ["Hospital in Port Sel hit. Nobody claims it.", "Ring tightened again, because of ships like the last one."],
    grain: ["Nobody died of hunger in Port Sel this week. It was the headline.", "Flour dust on the harbour wall. Somebody has written THANKS in it."],
    parts: ["Port Sel gets its water back. People stand in the street and drink.", "The cathedral clock in Port Sel strikes noon at noon."],
    people: ["Two hundred have now left Port Sel by sea. No ship admits to it.", "A baby born aboard “a boat”, says the birth certificate."],
    cash: ["Somebody has been paying for the Ring. Somebody has been paying to get through it. Same bank.", "Admiral retires early, to a house nobody can afford."],
    empty: ["Whole Ring turns out for one empty tanker. Four boats got in behind it.", "Drone runs out of battery following a ship that was only going round in circles."],
  },
};
export const newsFor = (c: Campaign, sea: SeaId, night: number, cargo: CargoId): string => {
  const lines = NEWS[sea][cargo];
  const before = c.log.filter((r) => r.sea === sea && r.cargo === cargo && !r.seized).length - 1;
  return lines[(lines.length === 8 ? night : Math.max(0, before)) % lines.length]!;
};

// ---------- Captain Renn ----------
const AGAIN: Record<SeaId, readonly string[]> = {
  strait: ["Missed.", "Missed again.", "Missed. But I know the engine now. An old ship with one bad bearing.", "Two meetings in one night. Greedy, or in debt. In my experience it’s debt.", "My officers want to fire a warning shot. I asked what we’d be warning them about. Nobody had an answer ready.", "A full moon, and still I missed them. I’m starting to wonder who taught them to read the sky.", "Nobody sane sails in that. So, not sane, or no choice."],
  shallows: ["They’ve sent me south after one ship. I didn’t argue. I’d have gone anyway.", "I counted ninety-one herring boats. There should be ninety.", "Our new boat is aground. The tanker is not. I’ve asked for a tide table.", "They wait for the water. Patience. I hadn’t expected patience.", "The harbour police asked me what the captain looks like. I said I’d know the handwriting.", "I watched a regatta for six hours through binoculars. I’ve started to recognise the boats. That one had no name on it.", "My officers call them “your captain” now. I’ve told them to stop."],
  ice: ["It’s quiet up here. You can hear an engine for miles. I lay awake listening for one.", "We followed the broken ice for an hour. It led to where we’d started.", "The icebreaker’s crew are proud of her. I didn’t tell them she can be heard from the moon.", "Somebody left a crate of medicine at the weather station. The weathermen say it was a whale.", "I asked headquarters what’s in the ships we do stop. They sent me a form.", "Under the lights I could see them plainly. Four miles off. I gave the order a little late. I’m not sure why.", "My fuel is frozen and theirs isn’t. I admire that, in a professional way."],
  ring: ["They’ve given me drones. I asked for a doctor for the crew. They gave me drones.", "From here you can see Port Sel. I hadn’t seen it before. I don’t think anyone who signs my orders has.", "I asked how long the Ring stays up. “Until it works.” I asked how we’d know.", "A woman on the quay held up a child so we could see it. I don’t know what she wanted me to do.", "I’ve written my report. All of it. I haven’t sent it. There’s nobody above me I’d trust to read it.", "I had them in the glass tonight. I told the drone crew the lens was fogged. It was, by then.", "One more night. I’ve told my officers that tomorrow I’ll be on the bridge myself, alone."],
};
/** What Renn writes about a captain who has mostly done good. */
const KIND: Partial<Record<SeaId, Record<number, string>>> = {
  strait: { 4: "We stopped a fishing boat with insulin aboard. The skipper wouldn’t say where he got it. My youngest officer looked at the floor.", 5: "I found a box of insulin floating by the third buoy. It’s in my locker. I haven’t logged it. I suppose I have now." },
  shallows: { 3: "A fisherman told me the tanker stopped to pull his cousin off a bank. He told me twice, to be sure I wrote it down." },
  ice: { 4: "I know what they’re carrying. I’ve known since the Strait. I’ve been writing “cargo unknown” for two months." },
};

/** Captain Renn's log on the morning after a night (counted from 0), or nothing. */
export function rennLog(c: Campaign, sea: SeaId, n: number, morning: Morning, seized: boolean): string {
  const miles = Math.round((c.learned.exitX ?? 900) / 100);
  const wait = ` The ship left the lane about ${miles} miles out. I’ll be waiting there.`;
  switch (morning.lesson) {
    case null:
      return "";
    case "first":
      return `I take command of the blockade tomorrow. The file says ghosts and fog. I say it’s one tanker.${wait}`;
    case "ghost":
      return "Twice now I’ve chased a ship that wasn’t there. I won’t again. From tomorrow my crews check every signal twice, so a ghost is worth half as much.";
    case "cloud":
      return sea === "ice" ? "The ship hides beside ice whenever a satellite comes. From tomorrow my patrols look behind every berg." : "The ship hides in cloud whenever a satellite comes. I’ve asked for better radar. From tomorrow, cloud won’t hide anyone from my patrols.";
    case "again": {
      const line = seized ? "We have the cargo. Not the captain, not yet." : ((c.sel >= 3 && KIND[sea]?.[n]) || AGAIN[sea][n] || "Missed again.");
      return line + wait;
    }
  }
}

export const GOODBYE: Record<CrewId, string> = {
  ines: "Ines has left the ship. She took her headphones and left a note: “I can hear what we’re carrying.”",
  bako: "Bako has left the ship. The engine sounds worse already. He’d say it was always going to.",
  lune: "Lune has left the ship. Your papers are in order. They say you’re a dentist.",
  tam: "Tam has left the ship. He’s standing on the quay, still watching the horizon, out of habit.",
};

// ---------- Port scenes ----------
export interface Scene {
  id: string;
  /** From which night, counted over the whole game from 1. */
  from: number;
  when?(c: Campaign): boolean;
  who: string;
  text: string;
  choices: ReadonlyArray<{ say: string; note?: string; does(c: Campaign): void; reply: string }>;
}
const join = (id: CrewId) => (c: Campaign): void => void (c.crew[id] = 0);
const aboard = (id: CrewId) => (c: Campaign): boolean => c.crew[id] !== undefined;
const tonight = (favour: Favour) => (c: Campaign): void => void (c.tonight = favour);
const all = (...acts: Array<(c: Campaign) => void>) => (c: Campaign): void => acts.forEach((act) => act(c));
const sel = (by: number) => (c: Campaign): void => void (c.sel += by);
const broker = (by: number) => (c: Campaign): void => void (c.broker += by);
const cheer = (by: number) => (c: Campaign): void => {
  for (const id of Object.keys(c.crew) as CrewId[]) c.crew[id]! += by;
};
const lost = (c: Campaign): void => void (c.learned.exitX = null);
const BOATS: Favour = { text: "extra fishing boats are out, and they’ll hide you.", boats: 1 };
const LOOKOUT: Favour = { text: "every patrol is on your chart.", lookout: true };
const QUIET: Favour = { text: "the ship is quieter, so patrols notice you from less far.", loud: 0.88 };
const fee = (v: number) => (c: Campaign): void => void (c.money = Math.max(0, c.money - v));

export const SCENES: readonly Scene[] = [
  { id: "ines", from: 2, who: "A woman with headphones round her neck", text: "“Your transmitter’s drifting. I could hear you from the post office. I used to do this for the Navy. Then I stopped.”", choices: [{ say: "“Can you start on Monday?”", note: CREW.ines.gift, does: join("ines"), reply: "“It is Monday,” says Ines." }, { say: "“I work alone.”", does: broker(1), reply: "“I know,” she says. “I could hear that too.”" }] },
  { id: "doctor", from: 3, who: "Dr. Maro, by radio from Port Sel", text: "“I don’t know who you are, and I’m told not to ask. I have nine children on one ward and insulin for four. I can’t pay you. I thought you should hear it from a person.”", choices: [{ say: "“I’ll see what the sky does.”", does: all(sel(1), tonight(BOATS)), reply: "“That’s more than anyone else has said.” She puts a call out to the fishing boats." }, { say: "Say nothing", does: broker(1), reply: "The line stays open for a while. Somebody is counting under their breath." }] },
  { id: "bako", from: 4, who: "A very large man, sitting on your gangway", text: "“I’ve been listening to your engine. I can’t sleep. Let me fix it or move it.”", choices: [{ say: "“Fix it.”", note: CREW.bako.gift, does: join("bako"), reply: "Bako is already below. You hear him apologising to something." }, { say: "“Move, please.”", does: tonight(QUIET), reply: "He moves. He’s already tightened something on his way out, and it does sound better." }] },
  { id: "bank", from: 5, who: "The man from the bank", text: "“We’re very fond of you at the bank. You’re our only tanker. I just like to come and look at it, in case it’s ours soon.”", choices: [{ say: "Offer him coffee", does: (c) => void (c.overdue -= 5_000), reply: "He drinks it standing up. It’s good coffee. He finds a small mistake in your favour." }, { say: "Let the harbour cat deal with him", does: all(cheer(1), (c) => void (c.overdue += 2_000)), reply: "He leaves with one shoelace. The crew talk about it for days. The shoelace is on your bill." }] },
  { id: "ines2", from: 7, when: aboard("ines"), who: "Ines, at three in the morning", text: "“There’s someone on the patrol channel who never says anything. Just opens the line and listens. I think it’s her.”", choices: [{ say: "“Say good evening.”", does: (c) => void (c.navy += 1), reply: "Ines does. There’s a pause. Then, very correctly: “Good evening.”" }, { say: "“Don’t touch it.”", does: tonight(LOOKOUT), reply: "She doesn’t. She leaves the headphones on all night, and writes down every patrol that calls in." }] },
  { id: "lune", from: 9, who: "A girl with ink on both hands", text: "“That’s the worst bill of lading I’ve ever seen. It says you’re carrying eleven hundred tonnes of ‘yes’. I’m Lune. I’m very expensive.”", choices: [{ say: "Pay her $12,000", note: CREW.lune.gift, does: (c) => { fee(12_000)(c); join("lune")(c); }, reply: "By evening you’re a registered research vessel. You study gulls." }, { say: "“I like ‘yes’.”", does: all((c) => void (c.heard.radio = false), broker(1)), reply: "She laughs, steals your pen, and corrects one line for nothing." }] },
  { id: "cat", from: 10, who: "Something in the chart room", text: "A cat has moved in. It’s asleep on the Shallows, exactly where the patrols were.", choices: [{ say: "Let it stay", does: all(cheer(1), tonight(QUIET)), reply: "It’s called Ballast now. It hates noise, so everyone walks softly." }] },
  { id: "tam", from: 12, who: "A boy on the harbour wall", text: "“Third bank’s dry at ten past four. Police boat turns at the red buoy. There’s a grey one nobody talks about. I’ve been watching since my brother left. I could watch from your boat.”", choices: [{ say: "“What’s your name?”", note: CREW.tam.gift, does: join("tam"), reply: "“Tam. I’m nineteen.” He’s not nineteen. He has good eyes." }, { say: "“Go home.”", does: tonight(LOOKOUT), reply: "“I can see it from here,” he says. “There’s nobody in it.” He tells you where the patrols are anyway." }] },
  { id: "broker", from: 13, who: "The broker, in person, which is new", text: "He’s smaller than his voice. “People ask me who I work for. I say: everybody, for ten per cent. It used to be a joke.”", choices: [{ say: "“Who buys the crates?”", does: (c) => { c.broker -= 1; c.navy += 1; }, reply: "He looks at you for a long time. “Both of them,” he says. “Obviously both of them.”" }, { say: "“I don’t want to know.”", does: all(broker(1), tonight({ text: "cargo pays 10% more.", pay: 1.1 })), reply: "“Good,” he says. “That’s worth ten per cent, that is.”" }] },
  { id: "bako2", from: 14, when: aboard("bako"), who: "Bako, holding a small brass bell", text: "“From the first ship I sank in. I mean, was on. You ring it when we get home. Every time. It’s not superstition, it’s maintenance.”", choices: [{ say: "Ring it", does: (c) => void (c.crew.bako! += 1), reply: "It’s a very quiet bell. That’s the good thing about it." }] },
  { id: "letter", from: 15, when: (c) => c.navy >= 1, who: "A letter with no stamp", text: "“You left the lane at the same place again. I shouldn’t tell you that. I’ve been wondering whether you do it on purpose. R.”", choices: [{ say: "Write back: “Change your patrol times.”", does: all((c) => void (c.navy += 1), lost), reply: "You post it in a bottle, because you can’t think how else. It seems to get there." }, { say: "Burn it", does: broker(1), reply: "Ballast watches it burn. Ballast would have kept it." }] },
  { id: "customs", from: 11, who: "A customs officer with a clipboard and no pen", text: "“Anything to declare?” He looks at the ship, then at the sky, then at his empty hand. “I’ve been told to check every tanker. I’ve been told a lot of things this week.”", choices: [{ say: "Lend him a pen", does: (c) => void (c.navy += 1), reply: "He writes down the weather. “Lovely evening,” he says, and gives the pen back." }, { say: "“Only debts.”", does: tonight({ text: "nothing unexpected is going to happen. He’s seen to it.", calm: true }), reply: "“Same,” he says, and waves you through." }] },
  { id: "low", from: 16, who: "An old woman selling eels", text: "“My son’s on the patrol boats and my other son’s in Port Sel. So I pray for bad aim.”", choices: [{ say: "Buy all the eels", does: all(fee(500), sel(1), tonight(BOATS)), reply: "There are a lot of eels. You find them for weeks." }, { say: "Wish her luck", does: tonight(QUIET), reply: "“Which one?” she says. Then she tells you which plate on your hull is rattling." }] },
  { id: "tam2", from: 18, when: aboard("tam"), who: "Tam, up the mast", text: "“There’s a light on the ice that goes on and off. Three long, one short. That’s what my brother and I used.”", choices: [{ say: "“Answer it.”", does: (c) => void (c.crew.tam! += 2), reply: "He does. It doesn’t answer back. He says that’s all right, it’s a long way." }, { say: "“It’s a buoy, Tam.”", does: (c) => void (c.crew.tam! -= 1), reply: "“I know it’s a buoy,” he says, after a while." }] },
  { id: "weather", from: 19, who: "Two weathermen at the edge of the map", text: "“We report the weather every six hours. Nobody’s answered since October. We’ve started making it nicer.”", choices: [{ say: "Leave them coffee and a newspaper", does: tonight({ text: "nothing unexpected is going to happen. They’ve promised you the weather.", calm: true }), reply: "They read the weather page first. They disagree with it." }] },
  { id: "lune2", from: 20, when: aboard("lune"), who: "Lune, quietly, for once", text: "“I did the papers for the crates. All of them. I got curious and looked at the numbers. They’re ours. I mean, they’re the Navy’s. Somebody’s selling them out of the back.”", choices: [{ say: "“Keep copies.”", does: (c) => void (c.navy += 2), reply: "She’s already kept copies. They’re in the cat’s basket." }, { say: "“Burn them.”", does: (c) => void (c.crew.lune! += 1), reply: "She burns them. She has a very good memory, though." }] },
  { id: "ines3", from: 21, when: aboard("ines"), who: "Ines, with one headphone on", text: "“She sang, last night. On the patrol channel. She must have thought it was off. It was a lullaby. She doesn’t know the second verse.”", choices: [{ say: "“Do you?”", does: (c) => { c.navy += 1; c.crew.ines! += 1; }, reply: "“Everyone from Port Sel does,” says Ines, and turns the dial up." }] },
  { id: "doctor2", from: 23, when: (c) => c.sel >= 5, who: "Dr. Maro, by radio", text: "“Eight of the nine went home. I wanted to tell you about the eight.”", choices: [{ say: "“Tell me about the ninth.”", does: (c) => void (c.sel += 1), reply: "She does. It takes a while. You don’t look at the chart once." }, { say: "“Tell me about the eight.”", does: cheer(1), reply: "One of them has decided to be a ship." }] },
  { id: "nils", from: 22, who: "Two men called Nils", text: "“Tell him,” says Nils, “that the boat was mine.” “Tell him,” says Nils, “that it was not.” They’ve been standing on the same quay for eleven years.", choices: [{ say: "Say the boat was nobody’s", does: tonight(BOATS), reply: "They look at you with the same face. For a moment they’re on the same side. It’s yours. They take both their boats out." }, { say: "Sell them both a drink", does: (c) => void (c.money += 200), reply: "It’s the first thing they’ve done together since the boat. You made two hundred dollars on it." }] },
  { id: "south", from: 25, who: "The harbourmaster at Kaldvik", text: "“You’re turning south? Into that?” He stamps your papers without reading them. “I never saw you. I’d like to not see you again in the spring.”", choices: [{ say: "“I’ll try not to be seen.”", does: lost, reply: "He loses the page with your route on it, and rings the harbour bell as you go. It’s much louder than Bako’s." }] },
  { id: "offer", from: 27, when: (c) => c.broker >= 3, who: "The broker’s employer", text: "A very good coat, and no name. “You could stop after this. We’d like you to run the whole fleet. You’d never have to get wet again.”", choices: [{ say: "“I’ll think about it.”", does: (c) => void (c.broker += 2), reply: "“People who think about it,” says the coat, “have already decided.”" }, { say: "“I like being wet.”", does: (c) => void (c.broker -= 1), reply: "The coat leaves. The room gets warmer." }] },
  { id: "bako3", from: 26, when: aboard("bako"), who: "Bako, looking at Port Sel through the wrong end of the binoculars", text: "“It looks better small.” He turns them round. He doesn’t say anything for a while. “My sister’s street is the one with no lights.”", choices: [{ say: "“We’ll bring her a pump.”", does: (c) => { c.crew.bako! += 1; c.sel += 1; }, reply: "“She’d only say it was the wrong pump,” says Bako. He goes below and starts packing one." }, { say: "Stand with him", does: (c) => void (c.crew.bako! += 1), reply: "You stand there until the watch changes, and then through the next one." }] },
  { id: "crates", from: 28, when: (c) => c.log.filter((r) => r.cargo === "crates" && !r.seized).length >= 4, who: "A boy selling shell cases as flowerpots", text: "“These ones are new,” he says. “They only started coming this year.” He turns one over to show you. You know the number on the bottom. You signed for it.", choices: [{ say: "Buy them all", does: (c) => { fee(2_000)(c); c.broker -= 1; }, reply: "He’s delighted. He says he can get you more. He says there’s always more." }, { say: "Walk on", does: (c) => void (c.sel -= 1), reply: "Behind you he’s explaining to someone else that they’re very good for geraniums." }] },
  { id: "renn", from: 29, when: (c) => c.navy >= 2, who: "Captain Renn, out of uniform, on your quay", text: "She’s shorter than her handwriting. “I’m not here,” she says. “If I had proof of who sells those crates, I could end the Ring with it. I have a radio and nobody to say it to. You have a ship.”", choices: [{ say: "“I might have some papers.”", does: (c) => void (c.navy += 2), reply: "She nods. She looks at Ballast. Ballast looks at her. Something is agreed." }, { say: "“You should go.”", does: lost, reply: "“Yes,” she says. At the corner she stops to look at the ship, all of it, from bow to stern. Her patrol is somewhere else tonight." }] },
  { id: "eve", from: 32, who: "The night before Port Sel", text: "Nobody’s sleeping. Somebody has made soup. The chart’s on the table with a cat on it, and from the deck you can see the lights of a city that isn’t supposed to have any.", choices: [{ say: "“Everybody get some rest.”", does: all(cheer(1), tonight(QUIET)), reply: "Nobody does. But they’re quiet about it." }, { say: "“Once more through the chart.”", does: tonight(LOOKOUT), reply: "You go through it until the soup’s cold. By then there isn’t a patrol out there you couldn’t greet by name." }] },
];
export const sceneFor = (c: Campaign, night: number): Scene | null => SCENES.find((s) => s.from <= night && night - s.from < 4 && !c.scenes.includes(s.id) && (s.when?.(c) ?? true)) ?? null;

// ---------- Between seas ----------
export const CROSSING: Partial<Record<SeaId, { title: string; text: string }>> = {
  strait: { title: "Out of the Strait", text: "East of Belmar the sea goes thin. Sandbanks come up for air twice a day, and there are more boats than water. The patrols are slower here. The gossip isn’t." },
  shallows: { title: "Past the last buoy", text: "You turn north until the chart runs out of names. There’s no cloud up here, just sky. But the icebergs are taller than the ship, and nobody looks behind them." },
  ice: { title: "Turning south", text: "The news has a picture of the Ring now: two hundred ships in a circle, with Port Sel in the middle like something they’re ashamed of. The only way home goes through it." },
};

// ---------- Endings ----------
export type EndingId = "lost" | "taken" | "home" | "rich" | "proof" | "convoy";
export const ENDINGS: Record<EndingId, { title: string; text: string; log: string; choice: string; note: string }> = {
  lost: { title: "The bank takes the ship", text: "The man from the bank walks the deck in quiet shoes. Ballast goes with the crew. You keep the chart, because nobody else can read it.", log: "I heard the tanker was sold. I kept the photographs.", choice: "", note: "" },
  taken: { title: "The Navy keeps the ship", text: "They don’t give it back this time. They tow it out of the harbour at noon with its lights on, past everyone you ever carried anything for. Ballast rides on the bow until the breakwater, then thinks better of it.", log: "We have the ship. It’s smaller than I’d imagined. Somebody had left soup on.", choice: "", note: "" },
  home: { title: "The ship is yours", text: "You pay the last of it. The man from the bank looks almost sorry. You sail out at noon, in the lane, with every light on and your signal as loud as it goes, and nobody in the world is interested.", log: "Tanker, outbound, all papers in order. I let it pass. I’d still like to meet whoever it was.", choice: "Pay off the ship and go home", note: "You’ve done enough." },
  rich: { title: "You’ll never get wet again", text: "The office is on the eleventh floor. There’s a fleet on the wall, in little brass ships, and somebody else moves them. You’ve stopped reading the news from Port Sel. Some nights you go down to the harbour and stand there until you’re cold.", log: "There are six tankers now. None of them is any good at it.", choice: "Take the broker’s offer", note: "Run the fleet. Never ask what’s in it." },
  proof: { title: "The second verse", text: "You give Renn the papers in the middle of the lane, in daylight, with both signals on. She reads them aloud on every channel there is. It takes forty minutes. By evening the Ring has gaps in it. By the end of the week it’s just ships, going home.", log: "End of log. I’m told I’ll be charged. I’m told there’s a queue of people who want to be charged with me. Ines taught me the second verse.", choice: "Give Renn the proof", note: "End the blockade, and whatever you were." },
  convoy: { title: "Every light in the harbour", text: "You go back in. This time it isn’t one ship. It’s ninety herring boats, a ferry, two weathermen in a dinghy and an icebreaker that says it’s lost. The Ring turns its lights on you, all of them, and nobody gives the order. Port Sel comes down to the quay to be counted.", log: "They asked why I didn’t fire. I said I was counting. I got to ninety-one.", choice: "Lead the last convoy into Port Sel", note: "Everyone you ever helped comes too." },
};
export function endingsOpen(c: Campaign): EndingId[] {
  return ["home", ...(c.broker >= 4 || c.money >= 200_000 ? ["rich" as const] : []), ...(c.navy >= 4 ? ["proof" as const] : []), ...(c.sel >= 9 ? ["convoy" as const] : [])] as EndingId[];
}
