import { isUUID } from "../../../guest/shared";
import { guestDatabase, loadGuestPage, guestFailure, submitGuestStory } from "../../../guest/server";

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const page = await loadGuestPage((await params).token);
    const receipt = request.headers.get("X-Receipt");
    if (page && isUUID(receipt)) {
      const { data } = await guestDatabase().from("guest_stories").select("id,guest_rooms!inner(join_token)")
        .eq("guest_rooms.join_token",(await params).token).eq("request_id",receipt).eq("status","approved")
        .not("photo_path", "is", null).maybeSingle();
      if (data) Object.assign(page,{storyId:data.id});
    }
    return Response.json(page, { status: page ? 200 : 404, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return guestFailure(error); }
}

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    await submitGuestStory(token, request);
    return Response.json({ status: "pending" });
  } catch (error) {
    return guestFailure(error);
  }
}

export async function PATCH(request:Request,{params}:{params:Promise<{token:string}>}){
 try{
 const {token}=await params;
 const {question,voter,choice}=await request.json();
 if(!isUUID(question)||!isUUID(voter)||!isUUID(token)||!["first","second"].includes(choice))return new Response(null,{status:400});
 const {data,error}=await guestDatabase().rpc("vote_guest_game",{p_token:token,p_question:question,p_voter:voter,p_choice:choice});
 if(error)throw error;
 return new Response(null,{status:data?204:409});
 }catch(error){return guestFailure(error)}
}
