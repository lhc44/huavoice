//! Fit isolated Mandarin vowel postures to Zee & Lee (2001), Tables 1 & 2.
//! Adult means are measurements; child targets are extrapolated, not measured.
//! The transfer-function objective is NOT a listening or ASR evaluation.
use chimera::airway::frequency::{find_peaks, transfer_function};
use chimera::anatomy::human::{ArticKey, HumanArtic, HumanBody, BODY_MALE, BODY_FEMALE, BODY_CHILD, NEUTRAL, rest_tip};
use chimera::phonetics::planner::vowel_table;
use chimera::util::optimize::{nelder_mead, NelderMeadOpts};
use chimera::voice::human_airway::HumanAirway;
use serde_json::{json, Value, Map};
const KEYS: [ArticKey; 8] = [ArticKey::TbX, ArticKey::TbY, ArticKey::Jaw, ArticKey::LipAp, ArticKey::LipProt, ArticKey::LipWidth, ArticKey::Root, ArticKey::Larynx];
const LO: [f64;8]=[1.2,5.0,0.05,0.12,0.,0.,-0.9,-1.3];
const HI: [f64;8]=[4.6,8.8,2.3,2.0,1.4,1.0,0.9,1.3];
const REFS: [(&str,[f64;3],[f64;3]);4]=[
 ("i",[300.42,2443.08,3384.78],[401.24,3036.76,3847.56]),
 ("y",[310.10,2030.64,2418.58],[423.84,2327.36,2999.88]),
 ("a",[956.98,1328.26,2813.06],[1104.04,1593.64,3188.38]),
 ("ɤ",[441.40,1059.34,2861.22],[426.52,1314.42,3460.70]),
];
fn pose(p:&[f64],old:&HumanArtic)->HumanArtic{
 let mut a=*old; for (i,k) in KEYS.iter().enumerate(){a.set(*k,p[i]);}
 let tip=rest_tip(a.jaw,a.tb_x,a.tb_y);
 a.tt_x=tip.x-0.4*a.tt_curl;a.tt_y=tip.y+2.0*a.tt_curl;a
}
fn measure(air:&mut HumanAirway,freqs:&[f64],a:&HumanArtic)->(Vec<f64>,f64){
 air.apply(a,0.0);let e=air.net.linear_elements();
 let h=transfer_function(&e,air.pharynx.first_node(),freqs,&[air.glottis_port]);
 let f=find_peaks(freqs,&h.mag,150.).iter().map(|p|p.freq).take(3).collect();
 let area=air.ph_areas.iter().chain(air.or_areas.iter()).copied().fold(f64::INFINITY,f64::min);(f,area)
}
fn err(f:&[f64],t:&[f64;3])->f64{if f.len()<3{return 10.0;} (0..3).map(|i|(f[i]/t[i]).ln().powi(2)*[1.,1.,0.6][i]).sum()}
fn pct(f:&[f64],t:&[f64;3])->f64{if f.len()<3{return 1000.;}(0..3).map(|i|((f[i]-t[i])/t[i]).abs()*100.).sum::<f64>()/3.}
fn run_body(name:&str,body:HumanBody)->Map<String,Value>{
 let freqs:Vec<_>=(0..360).map(|i|120.0_f64*(4600.0_f64/120.).powf(i as f64/359.)).collect();
 let mut air=HumanAirway::new(96000.,body);let mut table=Map::new();
 for (ipa,male,female) in REFS {
  let target=match name{"male"=>male,"female"=>female,_=>[male[0]*1.30,male[1]*1.33,male[2]*1.24]};
  let old=vowel_table()[name][ipa].artic.apply_to(&NEUTRAL);
  let x0:Vec<_>=KEYS.iter().map(|k|old.get(*k)).collect();
  let (before,_)=measure(&mut air,&freqs,&old);
  let mut cost=|p:&[f64]|{let a=pose(p,&old);let (f,area)=measure(&mut air,&freqs,&a);
   let limit=0.22*body.scale*body.scale;
   let prior:f64=p.iter().zip(&x0).map(|(x,y)|(x-y).powi(2)).sum();
   err(&f,&target)+0.004*prior+0.5*((limit-area).max(0.)/limit).powi(2)
   +if ipa=="y"{0.12*(p[5]-0.35).max(0.).powi(2)+0.08*(0.45-p[4]).max(0.).powi(2)}else{0.1*(0.55-p[5]).max(0.).powi(2)+0.08*(p[4]-0.35).max(0.).powi(2)}
  };
  let best=nelder_mead(&mut cost,&x0,NelderMeadOpts{lo:Some(LO.to_vec()),hi:Some(HI.to_vec()),step:Some(vec![0.24,0.25,0.2,0.18,0.18,0.12,0.15,0.15]),max_iter:Some(380),tol:Some(1e-5)});
  let fitted=pose(&best.x,&old); let (after,area)=measure(&mut air,&freqs,&fitted);
  let use_fit=pct(&after,&target)<pct(&before,&target)&&area>=0.16*body.scale*body.scale;
  let (a,actual)=if use_fit{(fitted,after)}else{(old,before.clone())};
  let mut patch=Map::new();for k in KEYS.into_iter().chain([ArticKey::TtCurl,ArticKey::TtX,ArticKey::TtY]){patch.insert(k.name().into(),json!(a.get(k)));}
  eprintln!("{name} {ipa}: {:.2}% -> {:.2}% (accepted={use_fit})",pct(&before,&target),pct(&actual,&target));
  table.insert(ipa.into(),json!({"artic":patch,"formants":actual,"target":target,"baseline":before,"baselineError":pct(&before,&target),"error":pct(&actual,&target),"accepted":use_fit,"reference":if name=="child"{"scaled adult estimate"}else{"Zee & Lee 2001"} }));
 }table
}
fn main(){
 let args:Vec<_>=std::env::args().collect();let which=args.get(1).map(String::as_str).unwrap_or("all");let mut out=Map::new();
 for (name,body) in [("male",BODY_MALE),("female",BODY_FEMALE),("child",BODY_CHILD)]{if which=="all"||which==name{out.insert(name.into(),json!(run_body(name,body)));}}
 println!("{}",serde_json::to_string_pretty(&out).unwrap());
}
