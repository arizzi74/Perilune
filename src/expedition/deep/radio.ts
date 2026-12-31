import {type DeepState} from './model'

// Seconds in simulated time. These envelopes drive the actual city lights,
// the radio display and the spacing of the receiver's three chirps at 1×.
export const beaconTrain={spacing:.39,length:.18}
export const echoTrain={spacing:.46,length:.39}

export function radioFrame(d:Pick<DeepState,'pulse'|'answer'>,time:number){
 const echo=d.answer!=null&&time>=d.answer&&(d.pulse==null||d.answer>=d.pulse)
 const stamp=echo?d.answer:d.pulse
 const {spacing,length}=echo?echoTrain:beaconTrain
 const t=stamp==null?-1:time-stamp
 if(t<0||t>=2*spacing+length)return
 const index=Math.floor(t/spacing)
 const position=(t-index*spacing)/length
 if(position<0||position>=1)return
 return {index,echo,intensity:Math.sin(Math.PI*position)**2}
}
