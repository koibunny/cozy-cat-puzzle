// Paths are relative to this module so local, Android and versioned Pages builds agree.
export const BACKGROUNDS=Object.freeze([
  {id:'window-living-room',name:'窗边客厅',first:1,last:5,color:'#e5bb85',message:'日光正好，慢慢安排。'},
  {id:'garden-greenhouse',name:'花园温室',first:6,last:10,color:'#dfd4b4',message:'花香轻轻，给小猫找个好位置。'},
  {id:'seaside-terrace',name:'海边露台',first:11,last:15,color:'#eee0c9',message:'海风轻柔，陪小猫歇一会儿。'},
  {id:'fireplace-cabin',name:'壁炉木屋',first:16,last:20,color:'#b6865e',message:'炉火暖暖，安心打个盹。'},
  {id:'sunlit-courtyard',name:'晴日庭院',first:21,last:25,color:'#c7d5ae',asset:'garden-greenhouse',wash:'#b3cb7a38',message:'光落在软垫上，小猫慢慢靠拢。'},
  {id:'twilight-cabin',name:'暮色木屋',first:26,last:30,color:'#89768f',asset:'fireplace-cabin',wash:'#51457665',message:'天色渐暗，给每只猫留个暖处。'},
].map(theme=>Object.freeze({...theme,image:new URL('backgrounds/'+(theme.asset??theme.id)+'.webp',import.meta.url).href})));

export function backgroundForLevel(levelId){
  return BACKGROUNDS.find(theme=>levelId>=theme.first&&levelId<=theme.last)??BACKGROUNDS[0];
}

export async function preloadBackgrounds(){
  return Promise.all(BACKGROUNDS.map(theme=>new Promise(resolve=>{
    const image=new Image();image.decoding='async';
    image.onload=()=>resolve({id:theme.id,loaded:true,width:image.naturalWidth,height:image.naturalHeight});
    // A decorative image failure must not prevent playing or restoring a save.
    image.onerror=()=>resolve({id:theme.id,loaded:false,width:0,height:0});
    image.src=theme.image;
  })));
}
