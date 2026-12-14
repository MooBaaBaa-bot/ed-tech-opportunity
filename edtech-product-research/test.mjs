import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validate} from './validate.mjs';
import {appendRecords} from './merge.mjs';
const data=JSON.parse(fs.readFileSync(new URL('./data.json',import.meta.url)));
test('public baseline validates',()=>validate(data));
test('repeat run does not duplicate events or issues',()=>{for(const k of ['events','issues']){const once=appendRecords([],data[k]);assert.deepEqual(appendRecords(once,data[k]),once);}});
test('history correction cannot silently overwrite',()=>assert.throws(()=>appendRecords(data.events,[{...data.events[0],after:'silent change'}])));
test('private fields and private links fail closed',()=>{const d=structuredClone(data);d.products[0].privateNote='secret';assert.throws(()=>validate(d));delete d.products[0].privateNote;d.sources[0].url='https://notion.so/private';assert.throws(()=>validate(d));});
test('unsafe URLs fail closed',()=>{const d=structuredClone(data);d.products[0].website='javascript:alert(1)';assert.throws(()=>validate(d));});
test('old announcements cannot be counted as current updates',()=>{const d=structuredClone(data);d.issues[0].eventIds.push('speak-20261020-tutor-call');assert.throws(()=>validate(d));});
test('DST window preserves local noon, not fixed 168 hours',()=>{const i=data.issues.find(i=>i.id==='2026-11-02-preview');assert(i,'首期历史不得删除');assert.equal((Date.parse(i.windowEnd)-Date.parse(i.windowStart))/3600000,169);for(const x of [i.windowStart,i.windowEnd])assert.equal(new Intl.DateTimeFormat('en-US',{timeZone:i.timezone,hour:'numeric',hourCycle:'h23'}).format(new Date(x)),'12');});
 test('catalog snapshot is complete and preserves all original product IDs',()=>{
 assert(data.catalogSync.sourceCount>=111);
 assert.equal(data.products.filter(p=>p.catalog&&p.catalog.origin!=='public-research').length,data.catalogSync.sourceCount);
 assert.equal(new Set(data.products.map(p=>p.name)).size,data.products.length);
 for(const id of ['d2l-lumi','khanmigo','magicschool','speak','openmaic','gauth'])assert(data.products.some(p=>p.id===id));
 for(const p of data.products)assert.equal(Object.keys(p.catalog.fields).length,20);
});
test('catalog import dates do not claim independent verification',()=>{
 const d=structuredClone(data),p=d.products.find(p=>p.catalog);p.verifiedAt=null;assert(p.catalog.syncedAt);validate(d);
 delete p.catalog;assert.throws(()=>validate(d));
});
test('catalog fields and website list also fail closed',()=>{
 for(const bad of ['私人备注','原始分数','internalPageId']){const d=structuredClone(data);d.products[0].catalog.fields[bad]='secret';assert.throws(()=>validate(d));}
 const d=structuredClone(data);d.products[0].catalog.websites.push('javascript:alert(1)');assert.throws(()=>validate(d));
});
test('discoveries are separate from dated releases and have evidence',()=>{
 const i=data.issues.find(i=>i.id==='2026-11-30-catalog');assert.equal(i.discoveries.length,5);assert.equal(i.eventIds.length,0);assert.equal(i.catalogAddedCount,105);
 const d=structuredClone(data);d.issues.find(row=>row.id===i.id).discoveries[0].sources=[];assert.throws(()=>validate(d));
});
test('current timezone and historical timezone are independent',()=>{
 assert.equal(data.schedule.timezone,'Asia/Shanghai');assert.equal(data.issues[0].timezone,'Asia/Shanghai');
 assert.equal(data.issues.find(i=>i.id==='2026-11-02-preview').timezone,'America/Los_Angeles');
});

test('public research profiles do not inflate source sync count',()=>{
 const publicRows=data.products.filter(p=>p.catalog?.origin==='public-research');
 assert(publicRows.length>=3);
 assert.equal(data.catalogSync.sourceCount,data.products.filter(p=>p.catalog).length-publicRows.length);
 for(const p of publicRows){assert.equal(p.catalog.recordCheckedAt,null);assert(p.verifiedAt);assert(p.facts.some(f=>f.sources.length));}
 const d=structuredClone(data);d.products.find(p=>p.catalog?.origin==='public-research').catalog.origin='source-import';assert.throws(()=>validate(d));
 const withFalseDate=structuredClone(data);withFalseDate.products.find(p=>p.catalog?.origin==='public-research').catalog.recordCheckedAt='2026-12-14';assert.throws(()=>validate(withFalseDate));
 const inflated=structuredClone(data);inflated.catalogSync.sourceCount+=publicRows.length;assert.throws(()=>validate(inflated));
});
test('December weekly issue separates current announcements and missed-week backfill',()=>{
 const issue=data.issues.find(i=>i.id==='2026-12-14');assert(issue);
 assert.equal(issue.windowStart,'2026-12-07T12:00:00+08:00');assert.equal(issue.windowEnd,'2026-12-14T12:00:00+08:00');
 assert.equal(issue.discoveries.length,3);assert.equal(issue.catalogAddedCount,0);
 for(const id of issue.backfillIds){const event=data.events.find(e=>e.id===id);assert(Date.parse(event.announcedAt)<Date.parse(issue.windowStart));assert.equal(event.classification,'历史补收录');}
});
