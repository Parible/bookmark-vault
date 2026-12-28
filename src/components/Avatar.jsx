import {useState} from 'react';
import Icon from './Icon.jsx';
export default function Avatar({user,size=32}) {
  const [failed,setFailed]=useState([]);
  const candidates=[user.photoURL,...(user.providerData||[]).map(p=>p.photoURL)].filter(v=>{try{return new URL(v).protocol==='https:';}catch{return false;}});
  const url=candidates.find(v=>!failed.includes(v));
  return url?<img className="avatar" width={size} height={size} alt="" src={url} referrerPolicy="no-referrer" onError={()=>setFailed(xs=>[...xs,url])}/>:<Icon name="user" size={Math.min(size,21)}/>;
}
