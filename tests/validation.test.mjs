import test from 'node:test'
import assert from 'node:assert/strict'
import { validate } from '../supabase/functions/_shared/validate.ts'

const pick = slug => [{slug,text:''}]
const primary = {first:'Jordan',last:'Example',email:'jordan@example.invalid',phone:'',preference:'email',age:'adult',relationship:'Primary',interests:pick('outreach')}
const person = (first,relationship,slug,age='adult') => ({...primary,first,relationship,age,email:'',preference:'',interests:pick(slug)})
const base = {
  type:'household',primary,label:'',address:{line1:'',line2:'',city:'',state:'',zip:''},
  members:[person('Casey','Spouse / partner','worship'),person('Jamie','Child','kids-youth','minor'),person('Riley','Sibling','teaching')],
  interests:pick('hospitality'),consent:true,guardian:true,
}

test('keeps household and four personal selections separate',()=>{
  const result=validate(base)
  assert.deepEqual(result.interests,pick('hospitality'))
  assert.deepEqual([result.primary,...result.members].map(p=>p.interests[0].slug),['outreach','worship','kids-youth','teaching'])
})
test('supports one-person household and optional interests',()=>{
  assert.deepEqual(validate({...base,primary:{...primary,interests:[]},interests:[],members:[],guardian:false}).members,[])
})
test('supports individual registration',()=>{
  assert.equal(validate({...base,type:'individual',primary:{...primary,relationship:'',interests:[]},interests:[],members:[],guardian:false}).type,'individual')
})
test('keeps optional personal interests on an individual registration',()=>{
  const interests=[...pick('worship'),{slug:'other',text:'Community garden'}]
  const individual={...base,type:'individual',primary:{...primary,relationship:'',interests},interests:[],members:[],guardian:false}
  assert.deepEqual(validate(individual).primary.interests,interests)
  assert.throws(()=>validate({...individual,interests:pick('hospitality')}))
  assert.throws(()=>validate({...individual,primary:{...individual.primary,interests:pick('unknown')}}))
})
test('rejects invalid contact, consent, relationships, interests and minor contact',()=>{
  for (const invalid of [
    {...base,consent:false}, {...base,guardian:false}, {...base,primary:{...primary,email:'invalid'}},
    {...base,primary:{...primary,phone:'abc'}}, {...base,members:[{...base.members[1],email:'child@example.invalid'}]},
    {...base,members:[{...base.members[0],relationship:'wrong'}]}, {...base,interests:pick('unknown')},
    {...base,interests:[...pick('worship'),...pick('worship')]}, {...base,interests:[{slug:'worship',text:'no'}]},
    {...base,label:'a'.repeat(101)}, {...base,members:Array(20).fill(base.members[0])},
  ]) assert.throws(()=>validate(invalid))
})
