// Offline responses for the simulator capture only. No accounts or network access.
export const restoreIOSSession=async()=>true
export const currentMember=async()=>({id:"sample",email:"demo@example.invalid",user_metadata:{full_name:"Maya Patel",name:"Maya Patel"}})
const circles=[
 ["🎶","Carnatic Music Lessons",12],["📚","Weekend Book Club",18],["🍲","Family Recipes",8],["🌍","Discover",42],["🌿","Community Garden",15],["🎨","Sketchbook Friends",7],["📷","Photography Walks",9],["🪴","Home & Garden",6]
].map(([icon,name,memberCount],i)=>({icon,name,memberCount,id:i+1,ownerId:"owner",ownerName:"Sam",role:"member",standing:null,privacy:i%2?"private":"discoverable",isDefault:i===3,memberTaxonomy:true,createdAt:"2026-01-01T00:00:00Z"}))
export async function authenticatedIOSRequest(path){
 const data={circles,discover:[],requests:[],invitations:[],loggedIn:true,access:{admitted:true,role:"member",trusted:true,canCreateCircle:true,acceptedGuidelines:true,circleCount:circles.length},moderating:[],openReports:{},hidden:[],blocked:[],directory:[],categories:[],items:[],notifications:[],unread:0}
 for(const k of 'saves learnedWordIds books songs recipes remedies facts words posts bookmarks discussions experiences shares folders members shelves uploads'.split(' '))data[k]=[]
 return new Response(JSON.stringify(data),{headers:{"Content-Type":"application/json"}})
}
