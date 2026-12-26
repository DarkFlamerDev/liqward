from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
import sys
P=Path(sys.argv[1] if len(sys.argv)>1 else './demo-v3-output')
P.mkdir(parents=True, exist_ok=True)
W,H=1280,720
reg='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
bold='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
mono='/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'
def font(n,kind='reg'):return ImageFont.truetype({'reg':reg,'bold':bold,'mono':mono}[kind],n)
def text(d,xy,msg,n=26,col='#E8F1FF',kind='reg'):
    d.text(xy,msg,font=font(n,kind),fill=col)
def wrap(d,xy,msg,n=26,maxw=1050,col='#A9BBD7',linegap=12):
    f=font(n); x,y=xy; line=''
    for w in msg.split():
        q=(line+' '+w).strip()
        if d.textlength(q,font=f)>maxw and line:
            d.text((x,y),line,font=f,fill=col);y+=n+linegap;line=w
        else:line=q
    if line:d.text((x,y),line,font=f,fill=col)
def header(idx,label):
    im=Image.new('RGB',(W,H),'#071020');d=ImageDraw.Draw(im)
    # Brand-inspired orbit, clean typography, no decorative lines behind text.
    d.ellipse((945,-290,1540,305),outline='#173256',width=2);d.ellipse((1020,-220,1470,230),outline='#193D62',width=2)
    d.ellipse((58,44,108,94),outline='#3993FF',width=5);d.ellipse((70,56,96,82),outline='#38E9AB',width=4);d.ellipse((78,64,88,74),fill='#38E9AB')
    text(d,(122,50),'LiqWard',29,kind='bold');text(d,(122,86),'STELLAR TESTNET  /  V3',14,'#7CA8D5','mono')
    text(d,(64,146),label.upper(),19,'#38E9AB','mono')
    d.line((64,649,1216,649),fill='#233854',width=2)
    text(d,(64,666),'TESTNET RECORD WALKTHROUGH • 26 DEC 2026 • NOT A LIVE TRADE',16,'#A0B6D6','mono')
    text(d,(1100,666),f'{idx}/6',18,'#38E9AB','mono')
    for k in range(6):
        d.rounded_rectangle((64+k*193,630,64+k*193+174,636),radius=3,fill='#38E9AB' if k<idx else '#29425E')
    return im,d
def box(d,x,y,w,h,lab,val,sub='',color='#38E9AB'):
    d.rounded_rectangle((x,y,x+w,y+h),radius=20,fill='#101E34',outline='#284765',width=2)
    text(d,(x+24,y+19),lab,19,'#A9BBD7','bold')
    text(d,(x+24,y+59),val,41,color,'bold')
    if sub: wrap(d,(x+24,y+117),sub,19,w-48,'#C6D4EC',6)
def save(im,i):im.save(P/f'scene{i}.png')
im,d=header(1,'01 / Problem & design')
text(d,(64,185),'A position that can defend itself.',47,kind='bold')
wrap(d,(64,254),'The Soroban guardian owns the Blend lending position and holds a separate repayment reserve. A caller can trigger a rescue when its health factor crosses the configured threshold.',28,1060)
box(d,64,388,356,190,'COLLATERAL','100 XLM','Supplied to Blend')
box(d,448,388,356,190,'BORROWED','30 USDC','Blend test USDC')
box(d,832,388,384,190,'RESERVE','10 USDC','Guardian-owned reserve')
save(im,1)
im,d=header(2,'02 / Health check')
text(d,(64,185),'Compute risk on-chain.',47,kind='bold')
wrap(d,(64,253),'The v3 guardian reads its own position and fresh oracle prices. Healthy positions and stale or future-dated prices are rejected.',28,1060)
box(d,64,384,356,190,'RECORDED HF','1.1969','Before v3 rescue','#FFB766')
box(d,448,384,356,190,'TRIGGER','1.25','Below trigger = eligible')
box(d,832,384,384,190,'TARGET','1.35','Post-repay condition')
save(im,2)
im,d=header(3,'03 / Permissionless rescue')
text(d,(64,185),'A separate wallet triggers rescue.',44,kind='bold')
wrap(d,(64,252),'Ledger 6452102: the recorded testnet transaction repaid the pool from the guardian reserve and paid a bounded bounty to a different caller.',27,1070)
box(d,64,378,548,190,'DEBT REPAYMENT','3.4033881','Blend test USDC → pool')
box(d,636,378,580,190,'CALLER BOUNTY','0.0340338','Blend test USDC → caller')
save(im,3)
im,d=header(4,'04 / Outcome receipt')
text(d,(64,185),'Rescue, with exact cost.',47,kind='bold')
box(d,64,277,548,190,'HEALTH FACTOR','1.1969 → 1.3501','Recorded v3 deploy record')
box(d,636,277,580,190,'TOTAL RESERVE DEBIT','3.4374219','3.4033881 + 0.0340338 test USDC')
wrap(d,(64,503),'Reserve 10 → 6.5625781 test USDC. Transaction effects verify transfers; historical health factor is documented in the deployment record.',24,1140)
save(im,4)
im,d=header(5,'05 / Owner exit')
text(d,(64,185),'Owner can repay and withdraw.',47,kind='bold')
box(d,64,277,548,190,'OVERPAY REFUND','3.4033820','Test USDC returned • ledger 6452104')
box(d,636,277,580,190,'COLLATERAL RETURN','100 XLM','Owner close • ledger 6452105')
wrap(d,(64,502),'The demonstrated guardian position is now closed / idle with debt zero. Prior failed attempts are visible in the Proof timeline.',26,1130)
save(im,5)
im,d=header(6,'06 / Verify it yourself')
text(d,(64,185),'No wallet required for the proof.',45,kind='bold')
for i,(num,lab,sub) in enumerate([('1','Open liqward.vercel.app','Choose Rescue Proof and the latest v3 receipt.'),('2','Verify the 45 transactions','Check Horizon ledger/status or open the explorer links.'),('3','Explore the simulator','Dashboard and Keeper previews do not move funds.')]):
    y=270+i*108
    d.rounded_rectangle((64,y,1216,y+91),radius=16,fill='#101E34',outline='#284765',width=2)
    text(d,(85,y+20),num,35,'#38E9AB','bold');text(d,(149,y+14),lab,25,kind='bold');text(d,(149,y+50),sub,20,'#ABC0DF')
text(d,(64,607),'No mainnet funds • No always-on hosted keeper • Browser signing not implemented.',18,'#A9BBD7')
save(im,6)
