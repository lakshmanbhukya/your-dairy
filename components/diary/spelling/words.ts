import type { Node } from "@tiptap/pm/model";

export const commonTypos: ReadonlyMap<string, string> = new Map(Object.entries({
  teh: "the", recieve: "receive", recieved: "received", definately: "definitely",
  seperate: "separate", occured: "occurred", occurrance: "occurrence", tommorow: "tomorrow",
  becuase: "because", becasue: "because", thier: "their", freind: "friend",
  wierd: "weird", taht: "that", adn: "and", wiht: "with", writting: "writing",
  beleive: "believe", acheive: "achieve", untill: "until",
  alwyas: "always", happend: "happened", realy: "really", embarassed: "embarrassed",
  langauge: "language", rememeber: "remember", diffrent: "different", yesturday: "yesterday",
  beutiful: "beautiful", beautifull: "beautiful", beatiful: "beautiful", beautful: "beautiful",
  resturant: "restaurant", restaraunt: "restaurant", restraunt: "restaurant",
  happyness: "happiness", mesage: "message", messsage: "message", messege: "message",
  neccessary: "necessary", necesary: "necessary", neccesary: "necessary",
  breakfest: "breakfast", brekfast: "breakfast", goverment: "government",
  accomodation: "accommodation", acommodation: "accommodation", accomodate: "accommodate",
  enviroment: "environment", environement: "environment",
  tommorrow: "tomorrow", tomorow: "tomorrow", tomarrow: "tomorrow",
  yestarday: "yesterday", yeserday: "yesterday", tonigth: "tonight",
  morining: "morning", mornign: "morning", evning: "evening", afternon: "afternoon",
  wednsday: "Wednesday", wensday: "Wednesday", febuary: "February",
  minuite: "minute", minites: "minutes", finaly: "finally", usualy: "usually",
  alreday: "already", alreadly: "already", allways: "always", somtimes: "sometimes",
  somthing: "something", evrything: "everything", everthing: "everything",
  nothng: "nothing", anythng: "anything", togethor: "together", togther: "together",
  freinds: "friends", freindship: "friendship", famly: "family", familly: "family",
  peopel: "people", poeple: "people", pepole: "people", childern: "children",
  brithday: "birthday", bithday: "birthday", releationship: "relationship",
  feelng: "feeling", feelling: "feeling", tierd: "tired", exausted: "exhausted",
  excieted: "excited", exitedly: "excitedly", gratefull: "grateful", greatful: "grateful",
  thankfull: "thankful", hopefull: "hopeful", nervouse: "nervous",
  embarassing: "embarrassing", embarrased: "embarrassed", dissapointed: "disappointed",
  disapointed: "disappointed", suprised: "surprised", suprise: "surprise",
  amazng: "amazing", awsome: "awesome", wonderfull: "wonderful", joyfull: "joyful",
  remeber: "remember", rember: "remember", remebered: "remembered",
  forgott: "forgot", happenned: "happened", hapened: "happened", thaught: "thought",
  thougt: "thought", throughtout: "throughout", beleived: "believed", beleif: "belief",
  begining: "beginning", comming: "coming", goign: "going", doign: "doing",
  runing: "running", plannning: "planning", tryed: "tried",
  studing: "studying", learing: "learning", meetng: "meeting", workign: "working",
  finnished: "finished", completly: "completely", succesful: "successful",
  sucessful: "successful", sucess: "success", acheived: "achieved", decison: "decision",
  oppurtunity: "opportunity", oportunity: "opportunity", experiance: "experience",
  knowlege: "knowledge", intresting: "interesting", intrested: "interested",
  importent: "important", dificult: "difficult", possibe: "possible", probaly: "probably",
  probalby: "probably", definetely: "definitely", definitly: "definitely",
  absolutly: "absolutely", basicly: "basically", especialy: "especially",
  actualy: "actually", exaclty: "exactly", truely: "truly", quikly: "quickly",
  suddently: "suddenly", immediatly: "immediately",
  accidently: "accidentally", accross: "across", arround: "around", betwen: "between",
  beacuse: "because", becouse: "because", becaue: "because", whith: "with",
  wich: "which", whcih: "which", woudl: "would", shoudl: "should", coudl: "could",
  hte: "the", tje: "the", tihs: "this", hsould: "should", abotu: "about",
  ahve: "have", haev: "have", havnt: "haven't", havent: "haven't", didnt: "didn't",
  doesnt: "doesn't", wasnt: "wasn't", werent: "weren't", couldnt: "couldn't",
  wouldnt: "wouldn't", shouldnt: "shouldn't", isnt: "isn't", arent: "aren't",
  coffe: "coffee", cofee: "coffee", choclate: "chocolate", delicous: "delicious",
  deliciious: "delicious", sandwhich: "sandwich", vegtables: "vegetables",
  recipie: "recipe", kichen: "kitchen", shoping: "shopping", grocceries: "groceries",
  adress: "address", appartment: "apartment", journy: "journey", vaccation: "vacation",
  travell: "travel", trafic: "traffic", vehical: "vehicle", bycicle: "bicycle",
  excercise: "exercise", exersize: "exercise", heathly: "healthy", medecine: "medicine",
  calender: "calendar", appoinment: "appointment", shedule: "schedule",
  shcool: "school", libary: "library", assigment: "assignment", buisness: "business",
  collegue: "colleague", computor: "computer", interent: "internet", passwrod: "password",
  conection: "connection", batery: "battery", picutre: "picture", phto: "photo",
}));

export function correction(word: string) {
  if (!/^[A-Z]?[a-z]+$/.test(word)) return;
  const fixed = commonTypos.get(word.toLowerCase());
  if (fixed) return word[0] === word[0].toUpperCase() ? fixed[0].toUpperCase() + fixed.slice(1) : fixed;
}

export interface Word { from: number; to: number; word: string }

export function wordsIn(block: Node) {
  const result: Word[] = [];
  if (block.type.spec.code) return result;
  const text = block.textBetween(0, block.content.size, "", "\n");
  // Consume addresses and identifiers whole so their individual parts aren't flagged.
  const tokens = /(?:https?:\/\/|www\.)\S+|[^\s@]+@\S+|[\w-]+(?:\.[\w-]+)+(?:\/\S*)?|[\p{L}\p{M}\p{N}_]+(?:['’][\p{L}\p{M}]+)*/giu;
  for (const match of text.matchAll(tokens)) {
    const word = match[0];
    if (word.length > 40 || !/^(?:[A-Z]?[a-z]+|I)(?:['’][a-z]+)*$/.test(word)) continue;
    const from = match.index;
    const to = from + word.length;
    const node = block.childAfter(from);
    if (!node.node?.isText || node.offset + node.node.nodeSize < to ||
        node.node.marks.some(mark => mark.type.spec.code || mark.type.name === "link")) continue;
    result.push({ from, to, word });
  }
  return result;
}
