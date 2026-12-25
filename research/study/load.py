import pandas as pd, numpy as np, re, glob, os
def vbt():
    fs=sorted(glob.glob('/home/claude/ten/raw/vbt/*.csv.gz'))
    d=pd.concat([pd.read_csv(f,sep=(';' if ';' in __import__('gzip').open(f,'rt',encoding='utf-8-sig').readline() else ','),encoding='utf-8-sig',low_memory=False) for f in fs]) if fs else pd.read_csv('/home/claude/ten/raw/thd/data/odds/atp_wta_match_odds.csv',low_memory=False)
    d['dt']=pd.to_datetime(d.date); d=d.drop_duplicates('match_id').sort_values(['dt','match_id']).reset_index(drop=True)
    d=d.rename(columns={'joueur1':'n1','joueur1_id':'p1','joueur2':'n2','joueur2_id':'p2','cote1_ouverture':'o1','cote2_ouverture':'o2','cote1_cloture':'c1','cote2_cloture':'c2','vainqueur_id':'w','duree_min':'dur','categorie':'cat','genre':'sex','tour':'rd','tournoi':'ev','tournoi_id':'evid'})
    d['surf']=d.surface.map({'dur':'H','dur intérieur':'I','terre battue':'C','gazon':'G','moquette intérieur':'I','moquette':'I'}).fillna('H')
    d['y']=d.dt.dt.year; d['win1']=(d.w==d.p1).astype(int); d=d[(d.w==d.p1)|(d.w==d.p2)].reset_index(drop=True); s=d.score.fillna('').astype(str)
    d['ret']=s.str.contains('ret|def|aba',case=False,regex=True); d['wo']=s.str.contains('w/o|w.o|walk',case=False,regex=True)
    def sets(x):
        a=b=ga=gb=0; tb=0
        for m in re.finditer(r'(\d+)-(\d+)(?:\((\d+)\))?',x):
            i,j=int(m[1]),int(m[2]); ga+=min(i,7) if i<20 else i; gb+=min(j,7) if j<20 else j
            if (max(i,j)>=6 and abs(i-j)>=2) or max(i,j)==7 or (max(i,j)>7): a+=i>j; b+=j>i
            tb+= max(i,j)==7 and min(i,j)==6
        return a,b,ga,gb,tb
    q=np.array([sets(x) for x in s]); d['s1'],d['s2'],d['g1'],d['g2'],d['tb']=q.T
    for k in 'oc':
        a,b=1/d[k+'1'],1/d[k+'2']; d['m'+k]=a+b-1; ok=(d['m'+k]>-.02)&(d['m'+k]<.15)
        # power method: a^k+b^k=1, fairer on long shots than dividing by the sum
        pa,pb=a.where(ok).values.copy(),b.where(ok).values.copy(); lo=np.full(len(d),.5); hi=np.full(len(d),3.)
        for _ in range(40):
            mid=(lo+hi)/2; f=pa**mid+pb**mid; up=f>1; lo=np.where(up,mid,lo); hi=np.where(up,hi,mid)
        d['p'+k]=pa**((lo+hi)/2)
    d['main']=d.cat.isin(['Main tour','Masters','Grand Chelem','Coupe Davis / BJK Cup'])
    return d
if __name__=='__main__':
    d=vbt(); d.to_pickle('m.pkl'); print(d.shape,d.dt.min(),d.dt.max()); print(d[['n1','n2','score','s1','s2','g1','g2','win1','pc','po','ret','wo']].sample(6,random_state=2).to_string())
    # does the winner agree with the score?
    k=d[~d.ret&~d.wo&(d.s1+d.s2>=2)]; print('winner disagrees with score', ((k.s1>k.s2)!=(k.win1==1)).mean(), len(k))
    c=d[d.main&d.pc.notna()&~d.wo]; print(c.groupby(['sex','y']).agg(n=('pc','size'),m=('mc','mean')))
    ll=lambda p,y:-(y*np.log(p)+(1-y)*np.log(1-p)).mean()
    for s in ('atp','wta'):
        x=c[(c.sex==s)&c.po.notna()]; print(s,len(x),'close',round(ll(x.pc,x.win1),4),'open',round(ll(x.po,x.win1),4))
