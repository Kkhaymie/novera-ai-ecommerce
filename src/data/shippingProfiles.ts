export interface ProductLogisticsProfile {
  productId: string;
  itemWeightKg?: number;
  itemLengthCm?: number;
  itemWidthCm?: number;
  itemHeightCm?: number;
  packedWeightKg?: number;
  packedLengthCm?: number;
  packedWidthCm?: number;
  packedHeightCm?: number;
  measurementStatus: 'verified' | 'seller_required';
  shippingClass: 'small' | 'standard' | 'bulky' | 'oversize' | 'unknown';
}
export const PRODUCT_LOGISTICS_PROFILES: ProductLogisticsProfile[] = [];
export function getLogisticsProfile(productId: string): ProductLogisticsProfile {
  return PRODUCT_LOGISTICS_PROFILES.find(p=>p.productId===productId) ?? {productId,measurementStatus:'seller_required',shippingClass:'unknown'};
}
export const DEMO_SHIPPING_ZONES = [
 {id:'ng',name:'Nigeria domestic',countries:['NG'],baseUsd:4.5,perKgUsd:1.2},
 {id:'west-africa',name:'West Africa',countries:['GH','BJ','SN','CI'],baseUsd:18,perKgUsd:4.5},
 {id:'africa',name:'Other Africa',countries:['ZA','KE','TZ','UG','RW','EG','MA','ZM'],baseUsd:28,perKgUsd:6},
 {id:'europe',name:'Europe',countries:['GB','IE','DE','FR','NL','ES','IT','PT','BE','AT','CH','SE','NO','DK','PL'],baseUsd:38,perKgUsd:8},
 {id:'north-america',name:'North America',countries:['US','CA','MX'],baseUsd:42,perKgUsd:9},
 {id:'asia-pacific',name:'Asia Pacific',countries:['AU','NZ','IN','PK','BD','SG','MY','TH','JP','CN','HK','KR','ID','PH','VN'],baseUsd:45,perKgUsd:9},
 {id:'other',name:'Other international destinations',countries:[],baseUsd:55,perKgUsd:11},
] as const;
export function estimateDemoShipping(destination:string,weightKg:number):{amountUsd:number;zone:string;estimateOnly:true;requiresVerifiedMeasurements:boolean} {
 const zone = DEMO_SHIPPING_ZONES.find(z=>z.countries.includes(destination as never)) ?? DEMO_SHIPPING_ZONES[DEMO_SHIPPING_ZONES.length-1];
 return {amountUsd:Math.round((zone.baseUsd + zone.perKgUsd * Math.max(0,weightKg))*100)/100,zone:zone.name,estimateOnly:true,requiresVerifiedMeasurements:true};
}
