# Groups the Human Reference Atlas organs into student-level parts, reduces their detail and writes small GLB files.
import bpy, re, sys, math, os
from mathutils import Vector
src, out = sys.argv[sys.argv.index('--')+1:][:2]
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def load(name):
    before=set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(src,name+'.glb'))
    return [o for o in bpy.data.objects if o not in before and o.type=='MESH']
def short(o): return re.sub(r'^(VH_[MF]_|Allen_)','',re.sub(r'\.\d+$','',o.name))
def make(objs, id, target, weld=1e-5):
    if not objs: print('!! nothing for',id); return None
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.parent, m = None, o.matrix_world.copy(); o.matrix_world=m; o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    if len(objs)>1: bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active; o.name=id; o.data.name=id
    o.data.materials.clear()
    while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
    while o.data.color_attributes: o.data.color_attributes.remove(o.data.color_attributes[0])
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=weld); bpy.ops.object.mode_set(mode='OBJECT')
    o.data.calc_loop_triangles(); n=len(o.data.loop_triangles)
    if n>target:
        d=o.modifiers.new('d','DECIMATE'); d.ratio=target/n
        bpy.ops.object.modifier_apply(modifier='d')
    if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    for p in o.data.polygons: p.use_smooth=True
    o.data.calc_loop_triangles(); print('  ',id,n,'->',len(o.data.loop_triangles))
    return o
def group(objs, rules):
    """rules: [(id, regex, triangles)] - first match wins; None drops."""
    made=[]; left=list(objs)
    for id,rx,target in rules:
        hit=[o for o in left if re.search(rx,short(o))]
        left=[o for o in left if o not in hit]
        if id is None:
            for o in hit: bpy.data.objects.remove(o,do_unlink=True)
        else: made.append(make(hit,id,target))
    if left: print('  unused:',[short(o) for o in left][:20])
    for o in left: bpy.data.objects.remove(o,do_unlink=True)
    return [m for m in made if m]
def sweep(id, path, sides=28, steps=70):
    """A smooth tube through (x,y,z,r) points, in atlas (y-up) coordinates."""
    P=[Vector((p[0],-p[2],p[1])) for p in path]; R=[p[3] for p in path]
    def cr(a,b,c,d,t): return 0.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t)
    pts=[];rs=[];n=len(P)-1
    for k in range(steps+1):
        f=k/steps*n; i=min(int(f),n-1); t=f-i
        q=[P[max(0,i-1)],P[i],P[i+1],P[min(n,i+2)]]; r=[R[max(0,i-1)],R[i],R[i+1],R[min(n,i+2)]]
        pts.append(cr(*q,t)); rs.append(max(1e-4,cr(*r,t)))
    verts=[];faces=[]; up=Vector((0,1,0.01)).normalized(); 
    for k,p in enumerate(pts):
        tan=(pts[min(k+1,steps)]-pts[max(k-1,0)]).normalized()
        a=up-tan*up.dot(tan)
        a=a.normalized() if a.length>1e-4 else Vector((1,0,0)); up=a; b=tan.cross(a)
        for s in range(sides):
            w=2*math.pi*s/sides; verts.append(p+(a*math.cos(w)+b*math.sin(w))*rs[k])
    for k in range(steps):
        for s in range(sides):
            faces.append((k*sides+s,k*sides+(s+1)%sides,(k+1)*sides+(s+1)%sides,(k+1)*sides+s))
    faces.append(tuple(range(sides))[::-1]); faces.append(tuple(steps*sides+s for s in range(sides)))
    m=bpy.data.meshes.new(id); m.from_pydata(verts,[],faces); m.update(); o=bpy.data.objects.new(id,m)
    bpy.context.scene.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    for p in m.polygons: p.use_smooth=True
    return o
STOMACH=[(.006,.425,-.030,.009),(.022,.420,-.026,.013),(.050,.432,-.014,.030),(.072,.415,-.002,.038),(.078,.380,.012,.036),(.066,.345,.028,.031),(.040,.322,.042,.025),(.010,.322,.044,.018),(-.012,.332,.036,.011)]
ESOPHAGUS=[(.000,.700,-.040,.008),(.000,.640,-.046,.008),(.004,.560,-.052,.008),(.006,.480,-.048,.008),(.006,.425,-.030,.009)]
def save(name, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(out,name+'.glb'),export_format='GLB',use_selection=True,export_yup=True,export_materials='NONE',export_normals=True,export_texcoords=False,export_animations=False)
    print('==',name,sum(len(o.data.loop_triangles) for o in objs if not o.data.calc_loop_triangles()))
FRONT=r'frontal|motor_cortex|rectus|orbital|frontomarginal|paracentral_lobule_rostral|rostral_gyrus|paracingulate'
PAR=r'postcentral|parietal|supramarginal|angular_gyrus|precuneus|paracentral_lobule_caudal'
TEMP=r'temporal|planum|fusiform_gyrus_temporal|parahippocampal|perirhinal|ambiens'
OCC=r'occipital|cuneus|lingual'
STEM=r'pons|pontine|medulla|midbrain|peduncle|colliculus|olive'
CEREB=r'cerebell|vermis|hindbrain'
jobs=sys.argv[sys.argv.index('--')+3:] or ['heart','lungs','brain','eye','kidney','digestion','body']
if 'heart' in jobs:
    reset(); a=load('3d-vh-m-heart'); v=load('3d-vh-m-blood-vasculature')
    r=[('left-atrium',r'^left_cardiac_atrium',9000),('right-atrium',r'^right_cardiac_atrium',9000),('right-ventricle',r'heart_right_ventricle',10000),('left-ventricle',r'heart_left_ventricle',8000),('septum','interventricular',4000),
       ('valves',r'_valve$',9000),('papillary',r'papillary_muscle',2000),
       ('aorta',r'^(aortic_arch|ascending_aorta|brachiocephalic_artery_a|left_common_carotid_artery_a|left_subclavian_artery_a|descending_aorta_a)$',7000),
       ('pulmonary-artery',r'^pulmonary_(trunk|artery_[LR])$',6000),('pulmonary-veins',r'^pulmonary_vein',5000),('vena-cava',r'^(superior_vena_cava|inferior_vena_cava_a)$',5000),
       ('coronary-arteries',r'coronary_artery',7000)]
    save('heart',group(a+v,r))
if 'lungs' in jobs:
    reset(); a=load('3d-vh-m-lung')+load('3d-vh-m-trachea')+load('3d-vh-m-main-bronchus')
    # lobes are found by their parent collection node
    def lobe(o):
        p=o.parent
        while p:
            m=re.search(r'lungs_([LR])_(upper|middle|lower)_lobe',p.name)
            if m: return m.group(1)+'_'+m.group(2)
            p=p.parent
        return ''
    for o in a:
        l=lobe(o)
        if l: o.name='LOBE_'+l+'_'+o.name
    r=[('left-upper-lobe','^LOBE_L_upper',5000),('left-lower-lobe','^LOBE_L_lower',5000),('right-upper-lobe','^LOBE_R_upper',4000),('right-middle-lobe','^LOBE_R_middle',3500),('right-lower-lobe','^LOBE_R_lower',5000),
       (None,r'^hilum',0),('rings',r'cartilage',16000),('trachea',r'^(trachea|carina)$',3000),('bronchi',r'bronch',26000)]
    save('lungs',group(a,r))
if 'brain' in jobs:
    reset(); a=load('3d-allen-m-brain')
    r=[('hippocampus',r'hippocampus|amygdalo',2400),('corpus-callosum',r'corpus_callosum',4000),('thalamus',r'^thalamus',3000),('hypothalamus',r'HTH|^hypothalamus',1200),
       ('cerebellum',CEREB,26000),('brain-stem',STEM,3600),
       ('occipital-lobe',OCC,17000),('temporal-lobe',TEMP,20000),('parietal-lobe',PAR,22000),('frontal-lobe',FRONT,30000),('white-matter','white_matter_of_forebrain',14000),('cingulate','cingulate|insula',6000),(None,'.',0)]
    save('brain',group(a,r))
if 'eye' in jobs:
    reset(); a=load('3d-vh-m-eye-l'); v=load('3d-vh-m-blood-vasculature')
    r=[('retina',r'^(retina|ora_serrata)',5000),('macula',r'^(macula|fovea)',900),('optic-disc','^optic_disc',2500),('cornea','^(cornea|corneo)',4000),('iris','^iris',9000),('ciliary-body',r'^(ciliary_body|ciliary_proc|suspensory)',9000),('lens','^lens',1684),('choroid','choroid',4000),('sclera','^sclera',6000),('vitreous','vitreous',3000),
       ('eye-vessels',r'(central_retinal_(artery|vein)|opthalmic_artery)_L',7000),(None,'.',0)]
    save('eye',group(a+v,r))
if 'kidney' in jobs:
    reset(); a=load('3d-vh-m-kidney-l'); v=load('3d-vh-m-blood-vasculature')
    r=[('capsule','capsule',5000),('hilum','^hilum',2500),('columns','renal_column',9000),('cortex','outer_cortex',8000),('papillae','papilla',1000),('pyramids','pyramid',9000),('renal-artery','right_renal_artery',1500),('renal-vein','renal_vein_L',1300),(None,'.',0)]
    save('kidney',group(a+v,r)+[sweep('ureter',[(.062,.300,-.018,.0075),(.052,.285,-.018,.006),(.044,.262,-.016,.0038),(.040,.235,-.014,.003),(.040,.200,-.012,.003)],16,40)])
if 'digestion' in jobs:
    reset(); a=load('3d-vh-m-liver')+load('3d-vh-m-pancreas')+load('3d-vh-m-small-intestine')+load('3d-sbu-m-large-intestine')
    r=[('liver','^liver_capsule',9000),('pancreas','pancreas',6000),('duodenum','duoden',2500),('small-intestine','ileum|jejunum',22000),('rectum','rectum',1500),('large-intestine','colon|caecum|appendix|ileocecal',14000),(None,'.',0)]
    g=group(a,r); g+=[sweep('stomach',STOMACH,36,90),sweep('esophagus',ESOPHAGUS,20,40)]
    save('digestion',g)
if 'body' in jobs:
    reset(); n=['3d-vh-m-heart','3d-vh-m-lung','3d-vh-m-trachea','3d-vh-m-main-bronchus','3d-allen-m-brain','3d-vh-m-liver','3d-vh-m-pancreas','3d-vh-m-small-intestine','3d-sbu-m-large-intestine','3d-vh-m-kidney-l','3d-vh-m-kidney-r','3d-vh-m-skin']
    a=[o for f in n for o in load(f)]
    for o in a:
        s=short(o)
        if o.parent and re.search('Hemisphere|brain',o.name+o.parent.name): o.name='BRAIN_'+s
    r=[('skin','^skin',26000),('liver','^liver_capsule',4000),('pancreas','pancreas',1500),('kidneys','kidney_capsule',4000),('small-intestine','ileum|jejunum|duoden',10000),('large-intestine','colon|caecum|rectum|appendix',7000),
       (None,r'^hilum|cartilage|bare_area|impression|surface|porta|segment_of_liver|lobe_of_liver|ligament|column|cortex_of_kid|papilla_L|pyramid|_valve|papillary',0),
       ('brain','^BRAIN_.*(gyrus|lobule|cortex|pole|cuneus|oper|cerebellum|pons|medulla|vermis|midbrain)',16000),
       ('trachea',r'^(trachea|carina|.*bronchus)$',5000),('lungs','bronchopulmonary',9000),('heart',r'atrium$|ventricle$|septum',8000),(None,'.',0)]
    g=group(a,r); g+=[sweep('stomach',STOMACH,24,50),sweep('esophagus',ESOPHAGUS,12,24)]
    save('body',g)
