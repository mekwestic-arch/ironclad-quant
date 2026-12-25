import numpy as np, pandas as pd
x=pd.read_pickle('x.pkl').set_index('i'); k=pd.read_pickle('k.pkl'); j=k.join(x[['sex','lv','y','sf','rd','bo','ret','zs','ze','ev','dt','r1','r2']]); j=j[(j.ask-j.bid).between(1,8)&j.bid.between(1,98)]
S=pd.concat([j.assign(p=(j.bid+j.ask)/200,a=j.ask/100,h=j.y),j.assign(p=1-(j.bid+j.ask)/200,a=1-j.bid/100,h=1-j.y)]); S['fee']=np.ceil(7*S.a*(1-S.a))/100; S['pnl']=(S.h-S.a-S.fee)/(S.a+S.fee)
def tab(g,by): t=g.groupby(by).agg(n=('h','size'),said=('p','mean'),got=('h','mean'),roi=('pnl','mean')); t['diff']=100*(t.got-t.said); t['se']=100*np.sqrt(t.said*(1-t.said)/t.n); t['roi']*=100; return t.round(3)
b=pd.cut(S.p,[0,.1,.2,.3,.4,.5,.6,.7,.8,.9,.95,1]); print('everything'); print(tab(S,b).to_string())
for s in 'mw':
    for nm,l in (('tour',S.lv>=2),('second tier',S.lv==1)): print(s,nm); print(tab(S[(S.sex==s)&l],pd.cut(S[(S.sex==s)&l].p,[0,.2,.4,.6,.8,.9,1])).to_string())
print('by surface, favorites'); f=S[S.p>.5]; print(tab(f,['sex','sf']).to_string()); print(tab(f[f.lv>=2],['sex','rd']).to_string()); print(tab(f,['sex','bo']).to_string())
# how prices move from the evening before
j['mid']=(j.bid+j.ask)/200; 
for h in ('b24','b12','b6','b3','b45','b15'):
    a=h.replace('b','a'); m=(j[h]+j[a])/200; z=m.between(.02,.98)&((j[a]-j[h])<=10); ll=lambda p,y:-(y*np.log(p)+(1-y)*np.log(1-p)).mean(); print(h,z.sum(),'ll then',round(ll(m[z],j.y[z]),4),'at start',round(ll(j.mid[z].clip(.01,.99),j.y[z]),4),'mean move',round(100*(j.mid[z]-m[z]).abs().mean(),2),'spread',(j[a]-j[h])[z].median())
