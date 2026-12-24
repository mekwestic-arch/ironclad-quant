// Exhaustive combo scan. in.bin: int32 N,F,C ; float e[N] ; int32 cl[N] (cluster id) ; uint8 split[N] ; uint8 X[F][N] ; int32 grp[F] (mutually exclusive group, -1 none)
// usage: scan in.bin depth minN mode reps seed topK splitmask  -> prints top combos by |z| on rows with split bit in mask; with reps>0 prints max |z| under random game sign flips
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <math.h>
#include <pthread.h>
static int SIDE=1;static int N,F,C,W; static float*e; static int*cl; static uint8_t*sp,*X; static int*grp; static uint64_t*B; static int depth,minN,topK,reps,mask; static float*E;
typedef struct{float z;float s;int n;int a,b,c,d;}R;
typedef struct{int id,nt;R*top;int nt_;float maxz[64];long tested;}T;
static int cmp(const void*a,const void*b){float x=((R*)a)->z*SIDE,y=((R*)b)->z*SIDE;return x<y?1:x>y?-1:0;}
static void eval(T*t,const uint64_t*m,int n,int a,int b,int c,int d,int*idx,float*cs,int*seen){
  int k=0;for(int w=0;w<W;w++){uint64_t v=m[w];while(v){idx[k++]=(w<<6)+__builtin_ctzll(v);v&=v-1;}}
  int ns=0;float s=0;for(int i=0;i<k;i++){int r=idx[i],g=cl[r];if(cs[g]==0&&!seen[C+g]){seen[ns++]=g;seen[C+g]=1;}cs[g]+=E[r];}
  float v=0;for(int i=0;i<ns;i++){float q=cs[seen[i]];s+=q;v+=q*q;}
  float z=v>0?s/sqrtf(v):0;t->tested++;
  if(reps==0){R x={z,s/n,n,a,b,c,d};if(t->nt_<topK*4){t->top[t->nt_++]=x;}else{qsort(t->top,t->nt_,sizeof(R),cmp);t->nt_=topK;t->top[t->nt_++]=x;}}
  else{extern int8_t*SG;float sv=sqrtf(v);for(int r=0;r<reps;r++){float q=0;const int8_t*g=SG+(long)r*C;for(int i=0;i<ns;i++)q+=cs[seen[i]]*g[seen[i]];q=q*SIDE/sv;if(q>t->maxz[r])t->maxz[r]=q;}}
  for(int i=0;i<ns;i++){cs[seen[i]]=0;seen[C+seen[i]]=0;}
}
int8_t*SG;
static int andc(uint64_t*o,const uint64_t*a,const uint64_t*b){int n=0;for(int w=0;w<W;w++){o[w]=a[w]&b[w];n+=__builtin_popcountll(o[w]);}return n;}
static int ok(int a,int b){return grp[a]<0||grp[a]!=grp[b];}
static void*run(void*p){T*t=p;uint64_t*m2=malloc(W*8),*m3=malloc(W*8),*m4=malloc(W*8);int*idx=malloc(N*4),*seen=calloc(2*C,4);float*cs=calloc(C,4);
  for(int a=t->id;a<F;a+=t->nt){const uint64_t*ma=B+(long)a*W;int n1=0;for(int w=0;w<W;w++)n1+=__builtin_popcountll(ma[w]);if(n1<minN)continue;eval(t,ma,n1,a,-1,-1,-1,idx,cs,seen);if(depth<2)continue;
    for(int b=a+1;b<F;b++){if(!ok(a,b))continue;int n2=andc(m2,ma,B+(long)b*W);if(n2<minN)continue;eval(t,m2,n2,a,b,-1,-1,idx,cs,seen);if(depth<3)continue;
      for(int c=b+1;c<F;c++){if(!ok(a,c)||!ok(b,c))continue;int n3=andc(m3,m2,B+(long)c*W);if(n3<minN||n3==n2)continue;eval(t,m3,n3,a,b,c,-1,idx,cs,seen);if(depth<4)continue;
        for(int d=c+1;d<F;d++){if(!ok(a,d)||!ok(b,d)||!ok(c,d))continue;int n4=andc(m4,m3,B+(long)d*W);if(n4<minN||n4==n3)continue;eval(t,m4,n4,a,b,c,d,idx,cs,seen);}}}}
  return 0;}
int main(int c,char**v){SIDE=atoi(v[8]);FILE*f=fopen(v[1],"rb");int h[3];if(fread(h,4,3,f)!=3)return 1;N=h[0];F=h[1];C=h[2];e=malloc(N*4);cl=malloc(N*4);sp=malloc(N);X=malloc((long)F*N);grp=malloc(F*4);
  if(fread(e,4,N,f)!=N||fread(cl,4,N,f)!=N||fread(sp,1,N,f)!=N||fread(X,1,(long)F*N,f)!=(long)F*N||fread(grp,4,F,f)!=F)return 2;
  depth=atoi(v[2]);minN=atoi(v[3]);reps=atoi(v[4]);srand48(atoi(v[5]));topK=atoi(v[6]);mask=atoi(v[7]);W=(N+63)/64;B=calloc((long)F*W,8);E=e;
  for(int k=0;k<F;k++)for(int i=0;i<N;i++)if(X[(long)k*N+i]&&(sp[i]&mask))B[(long)k*W+(i>>6)]|=1ull<<(i&63);
  if(reps){SG=malloc((long)reps*C);for(long i=0;i<(long)reps*C;i++)SG[i]=drand48()<.5?1:-1;}
  T t[2];pthread_t th[2];for(int i=0;i<2;i++){memset(&t[i],0,sizeof(T));t[i].id=i;t[i].nt=2;t[i].top=malloc(sizeof(R)*(topK*4+4));pthread_create(&th[i],0,run,&t[i]);}for(int i=0;i<2;i++)pthread_join(th[i],0);
  printf("tested %ld\n",t[0].tested+t[1].tested);
  if(reps){for(int r=0;r<reps;r++)printf("%.3f ",fmaxf(t[0].maxz[r],t[1].maxz[r]));puts("");}
  else{int n=t[0].nt_+t[1].nt_;R*a=malloc(sizeof(R)*n);memcpy(a,t[0].top,sizeof(R)*t[0].nt_);memcpy(a+t[0].nt_,t[1].top,sizeof(R)*t[1].nt_);qsort(a,n,sizeof(R),cmp);for(int i=0;i<n&&i<topK;i++)printf("%d %d %d %d %d %.5f %.4f\n",a[i].a,a[i].b,a[i].c,a[i].d,a[i].n,a[i].s,a[i].z);}
}
