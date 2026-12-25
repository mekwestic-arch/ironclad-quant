import numpy as np, pandas as pd, statsmodels.api as sm, warnings; warnings.filterwarnings('ignore')
x=pd.read_pickle('x.pkl'); x=x[(x.lv>=2)&(x.wo==0)&(x.yr>=2022)].copy()
for z in 'ab': x['ht_'+z]=x['ht_'+z].where(x['ht_'+z].between(150,225))
def feats(x):
    f=pd.DataFrame(index=x.index); L=lambda s:np.log1p(s)
    f['elo']=x.ze; f['sr']=x.zs3; f['sr5']=np.where(x.bo==5,x.zs3,0); f['elo5']=np.where(x.bo==5,x.ze,0)
    f['surf']=x.Oe
    r1,r2=x.r1.fillna(600).clip(1,1500),x.r2.fillna(600).clip(1,1500); f['rank']=np.log(r2/r1)
    f['age']=((x.age_b.fillna(26)-27).clip(0,12)-(x.age_a.fillna(26)-27).clip(0,12)); f['young']=((x.age_b.fillna(26)-21).clip(-5,0)-(x.age_a.fillna(26)-21).clip(-5,0))
    f['rust']=((x.rest_a>30).astype(int)-(x.rest_b>30)); f['rust90']=((x.rest_a>90).astype(int)-(x.rest_b>90)); f['cold']=((x.c30_a==0).astype(int)-(x.c30_b==0))
    f['m1']=(x.m1_a-x.m1_b)/100; f['m3']=(x.m3_a-x.m3_b)/100; f['m7']=(x.m7_a-x.m7_b)/100; f['m14']=(x.m14_a-x.m14_b)/100; f['long1']=(x.m1_a>170).astype(int)-(x.m1_b>170); f['b2b']=(x.rest_a<.8).astype(int)-(x.rest_b<.8)
    f['form']=x.form_a-x.form_b; f['streak']=x.streak_a.clip(-6,8)-x.streak_b.clip(-6,8); f['retd']=(x.lret_a<21).astype(int)-(x.lret_b<21)
    f['h2h']=x.h2r; f['h2w']=x.h2w.clip(-4,4)
    f['ht']=(x.ht_a.fillna(x.ht_a.mean())-x.ht_b.fillna(x.ht_b.mean()))/10; f['lefty']=(x.hand_a=='L').astype(int)-(x.hand_b=='L')
    f['exp']=np.log((x.na_+5)/(x.nb_+5))
    return f
if __name__=='__main__':
    for sex in 'w':
        q=x[x.sex==sex]; f=feats(q); y=q.y; tr=q.yr<=2024; te=~tr; sd=f[tr].std().replace(0,1); z=f/sd; dead=[c for c in f if f[c].abs().max()==0]
        ll=lambda p,y:-(y*np.log(p)+(1-y)*np.log(1-p)).mean()
        def fit(cols,extra=None): m=sm.Logit(y[tr],z.loc[tr,cols]).fit(disp=0); return m,ll(m.predict(z.loc[tr,cols]),y[tr]),ll(m.predict(z.loc[te,cols]),y[te])
        for c in (['elo'],['sr'],['elo','sr'],['elo','sr','sr5'] if sex=='m' else ['elo','sr'],['elo','sr','surf'],['elo','sr','rank'],['elo','sr','rank','h2h'],['elo','sr','rank','form'],['elo','sr','rank','age','young'],['elo','sr','rank','rust','rust90','cold'],['elo','sr','rank','m1','m3','m7','m14','long1','b2b'],['elo','sr','rank','ht','lefty'],['elo','sr','rank','exp']): m,a,b=fit(c); print(sex,'+'.join(c).ljust(50),round(a,5),round(b,5))
        m,a,b=fit([c for c in f if c not in dead]); print(sex,'all'.ljust(50),round(a,5),round(b,5)); t=pd.DataFrame({'coef':m.params,'t':m.tvalues}).round(3); m2=sm.Logit(y,z.drop(columns=dead)).fit(disp=0); t['t_all_years']=m2.tvalues.round(1); print(t.T.to_string())
        k=te&q.zc.notna(); print('same priced matches: model',round(ll(m.predict(z[k]),y[k]),4),'close',round(ll(1/(1+np.exp(-q.zc[k])),y[k]),4))
