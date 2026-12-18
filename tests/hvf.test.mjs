import test from "node:test";
import assert from "node:assert/strict";
import {validateHVF,EXAMPLES} from "../src/huavoice/hvf.mjs";
test("both examples are valid",()=>{assert.equal(validateHVF(EXAMPLES.sing).notes.length,5);assert.equal(validateHVF(EXAMPLES.speech).rate,1);});
test("reject malformed notes, oversized playback and orphan ties",()=>{for(const notes of [[{midi:60,beats:1,lyric:"~"}],[{midi:100,beats:1,lyric:"你"}],[{midi:60,beats:0,lyric:"你"}],[{midi:0,beats:1,lyric:""}]])assert.throws(()=>validateHVF({...EXAMPLES.sing,notes}));assert.throws(()=>validateHVF({...EXAMPLES.sing,bpm:0}));});
test("pinyin and rests survive normalization",()=>{const p=validateHVF({...EXAMPLES.sing,notes:[{midi:60,beats:1,lyric:"行",pinyin:"hang2"},{midi:0,beats:1,lyric:"ignored"}]});assert.equal(p.notes[0].pinyin,"hang2");assert.equal(p.notes[1].lyric,"");});

