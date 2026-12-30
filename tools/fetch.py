"""Download the CC0 Poly Haven sources into raw/ and verify each file's checksum."""
import json,os,hashlib,urllib.request as u,concurrent.futures as c
H={"User-Agent":"asset-fetch"}
def g(url):
    for k in range(4):
        try: return u.urlopen(u.Request(url,headers=H),timeout=15).read()
        except Exception as e: err=e
    raise err
T="asphalt_snow worn_asphalt asphalt_02 snow_02 snow_03 japanese_wooden_wall japanese_cedar_planks japanese_stone_wall grey_roof_tiles_02 concrete_wall_008 painted_plaster_wall corrugated_iron_02 japanese_zelkova_bark thatch_roof_angled fabric_pattern_07 denim_fabric_03 brown_leather".split()
S="qwantani_dusk_2_puresky modern_evening_street cobblestone_street_night".split()
M="antique_katana_01 wooden_lantern_01 street_lamp_01 street_lamp_02 modular_electricity_poles covered_car concrete_road_barrier wooden_barrels_01 wooden_crate_02 vintage_oil_lamp utility_box_01 dead_tree_trunk".split()
J=[]
def files(n): return json.loads(g("https://api.polyhaven.com/files/"+n))
def plan(a):
    k,n=a;f=files(n)
    if k=="t": return [(f"raw/tex/{n}_{s}.jpg",f[m]["1k"]["jpg"]) for m,s in (("Diffuse","c"),("nor_gl","n"),("arm","m")) if m in f]
    if k=="h": return [(f"raw/hdri/{n}.hdr",f["hdri"]["2k"]["hdr"])]
    x=f["gltf"]["1k"]["gltf"];return [(f"raw/models/{n}/{n}.gltf",x)]+[(f"raw/models/{n}/{p}",i) for p,i in x["include"].items()]
def get(a):
    p,i=a;p=os.path.normpath(p);assert p.startswith("raw/")
    if not i["url"].startswith("https://dl.polyhaven.org/"): return p+" SKIPPED host"
    if os.path.exists(p) and hashlib.md5(open(p,"rb").read()).hexdigest()==i["md5"]: return
    d=g(i["url"]);
    if hashlib.md5(d).hexdigest()!=i["md5"]: return p+" BAD CHECKSUM"
    os.makedirs(os.path.dirname(p),exist_ok=True);open(p,"wb").write(d)
with c.ThreadPoolExecutor(10) as x:
    for r in x.map(plan,[("t",n) for n in T]+[("h",n) for n in S]+[("m",n) for n in M]): J+=r
    bad=[r for r in x.map(get,J) if r]
print(len(J),"files; problems:",bad or "none")
