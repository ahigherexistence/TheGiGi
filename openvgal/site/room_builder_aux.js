async function  doDownload(filename, scene) {
	console.log('start download  ' + filename);
	
	await BABYLON.GLTF2Export.GLBAsync(scene, filename).then((glb) => {
	  glb.downloadFiles();
	  console.log('end download  ' + filename);
	});

}


var text3D_builder=function(name, item_position, vector, parent, scene){
	const north_vector=new BABYLON.Vector3(0, 0, 1);
	maxLength=1.3;
	
	texto=name.replace("root", "Hall");
	texto=texto.replace(/d_(.+)_\d+/, "$1");
	
	myText = BABYLON.MeshBuilder.CreateText("T_" + texto, texto, fontContent, {
		size: 0.2,
		resolution: 5, 
		depth: 0.1,
		sideOrientation:2 }, scene);

	//scale it
	scene.executeWhenReady(function () {
		// Assuming the text is aligned along the X axis, measure its length
		myText.refreshBoundingInfo();
		var boundingInfo = myText.getBoundingInfo();
		var textWidth = boundingInfo.maximum.x - boundingInfo.minimum.x;

		// Check if the text exceeds the maximum length
		if (textWidth > maxLength) {
			// Calculate the required scaling factor
			var scaleFactor = maxLength / textWidth;

			// Apply the scaling factor to the text mesh
			myText.scaling.x = scaleFactor;
			myText.scaling.y = scaleFactor; // Optional: Scale uniformly in Y to maintain aspect ratio
			// Note: Adjust Z scaling as needed, or leave it if uniform scaling is desired
		}
	});
	
	//place it
	myText.parent=parent;
	myText.position=new BABYLON.Vector3(item_position.x, item_position.y, item_position.z);
	
	//rotate
	var crossProduct = BABYLON.Vector3.Cross(north_vector, vector);
	// Calculate the dot product and use it to find the angle between vectors
    let dotProduct = BABYLON.Vector3.Dot(north_vector, vector);
    let angle = Math.acos(dotProduct);
	
	// Adjust the angle based on the direction of the cross product
    if (crossProduct.y < 0) {
        angle = -angle;
    }
	//let angle=Math.acos(BABYLON.Vector3.Dot(north_vector, vector)) * Math.sign(crossProduct.y);
		
	myText.rotate(BABYLON.Axis.Y, angle  , BABYLON.Space.LOCAL);
	
	//assign material
	myText.material = BJS_materials["MAT_Universal_Door_Text_Embossed"] || BJS_materials["BJS_black_metal"];
		

}

var plaque_builder = function(name, item_position, item_size, vector, metadata, scene, artRootAttach) {
	// Renders an optional museum-style plaque below artwork using DynamicTexture
	// metadata format: "ID #N Title\nSubtitle" — ID prefix is stripped for display

	var plaqueText = metadata.replace(/^ID\s*#\d+\s*/, '');
	if (!plaqueText.trim()) return;

	var lines = plaqueText.split('\n');
	var titleText = lines[0] || '';
	var subtitleText = lines.length > 1 ? lines[1] : '';

	// Plaque dimensions proportional to artwork
	var plaqueW = item_size.width * 0.3;
	var plaqueH = plaqueW * 0.3;
	var texW = 512;
	var texH = Math.round(texW * (plaqueH / plaqueW));

	var dynTex = new BABYLON.DynamicTexture("plaqueTex_" + name, {width: texW, height: texH}, scene, false);
	var ctx = dynTex.getContext();

	// Warm neutral background
	ctx.fillStyle = "#d8d5d0";
	ctx.fillRect(0, 0, texW, texH);

	// Title — subdued dark text, centered
	var titleSize = Math.round(texH * 0.32);
	ctx.font = "bold " + titleSize + "px Inter, Arial, sans-serif";
	ctx.fillStyle = "#4a4a44";
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	var centerX = texW / 2;
	var centerY = subtitleText ? (texH * 0.38) : (texH / 2);
	ctx.fillText(titleText, centerX, centerY);

	// Subtitle — muted text, centered
	if (subtitleText) {
		var subSize = Math.round(texH * 0.22);
		ctx.font = subSize + "px Inter, Arial, sans-serif";
		ctx.fillStyle = "#78786f";
		ctx.fillText(subtitleText, centerX, centerY + titleSize * 0.9);
	}

	dynTex.update();

	var plaqueMat = new BABYLON.StandardMaterial("plaqueMat_" + name, scene);
	plaqueMat.diffuseTexture = dynTex;
	plaqueMat.emissiveTexture = dynTex;
	plaqueMat.specularColor = new BABYLON.Color3(0, 0, 0);
	plaqueMat.disableLighting = true;

	var base_vector = new BABYLON.Vector3(0, 0, 0);
	var abstractPlane = BABYLON.Plane.FromPositionAndNormal(base_vector, vector);

	var plaquePlane = BABYLON.MeshBuilder.CreatePlane("lbl_plaque_" + name, {
		sourcePlane: abstractPlane,
		width: plaqueW,
		height: plaqueH,
		sideOrientation: BABYLON.Mesh.SINGLESIDE
	}, scene);

	// Position: centered below frame
	var plaqueOffsetDown = (item_size.height / 2 + margin / 2 + plaqueH / 2 + 0.03);

	plaquePlane.position = new BABYLON.Vector3(item_position.x, item_position.y, item_position.z)
		.add(vector.scale(3 * item_separation / 2))
		.subtract(new BABYLON.Vector3(0, plaqueOffsetDown, 0));

	plaquePlane.material = plaqueMat;
	plaquePlane.isPickable = false;

	if (artRootAttach && artRootAttach.getClassName && artRootAttach.getClassName() === "TransformNode") {
		plaquePlane.metadata = plaquePlane.metadata || {};
		plaquePlane.metadata.openvgalPlaqueAttached = true;
		openvgal_parentKeepWorldPose(plaquePlane, artRootAttach);
	} else {
		let existing_plaques = scene.getMeshByName('plaques');
		if (existing_plaques) {
			if (existing_plaques.material) existing_plaques.material.dispose(false);
			var merged_mesh = BABYLON.Mesh.MergeMeshes([existing_plaques, plaquePlane], true, false, undefined, false, true);
			merged_mesh.name = "plaques";
		} else {
			plaquePlane.name = "plaques";
		}
	}
}

/** Parent `child` under `parent` so world position/rotation/scale stay the same. */
function openvgal_parentKeepWorldPose(child, parent) {
	child.computeWorldMatrix(true);
	parent.computeWorldMatrix(true);
	// Babylon: childWorld = childLocal * parentWorld  =>  childLocal = childWorld * inv(parentWorld)
	var invP = BABYLON.Matrix.Invert(parent.getWorldMatrix());
	var localM = child.getWorldMatrix().multiply(invP);
	var pos = new BABYLON.Vector3();
	var rot = new BABYLON.Quaternion();
	var scl = new BABYLON.Vector3();
	localM.decompose(scl, rot, pos);
	child.parent = parent;
	child.position.copyFrom(pos);
	child.rotationQuaternion = rot.clone();
	child.rotation.set(0, 0, 0);
	child.scaling.copyFrom(scl);
}

var item_builder= function(name, item_position, item_size, vector, material,scene, item_shadow_material=null){
	//places artwork as an image texture
	//adds a frame and both elements have a customizable separation from the wall
	//the thickness of the frame is half the separation
	
	const shadow_scale=1.3;
	var base_vector=new BABYLON.Vector3(0, 0, 0);
	const north_vector=new BABYLON.Vector3(0, 0, 1);
	var abstractPlane = BABYLON.Plane.FromPositionAndNormal(base_vector,vector );
	var item = BABYLON.MeshBuilder.CreatePlane(name, {sourcePlane: abstractPlane, width:item_size.width, height: item_size.height, sideOrientation: BABYLON.Mesh.SINGLESIDE},scene);

	var artShadow = null;
	if (item_shadow_material!=null) {
		artShadow = BABYLON.MeshBuilder.CreatePlane("artshadow_" + name, {sourcePlane: abstractPlane, width:item_size.width*shadow_scale, height: item_size.height*shadow_scale, sideOrientation: BABYLON.Mesh.SINGLESIDE},scene);
		artShadow.position=new BABYLON.Vector3(item_position.x, item_position.y, item_position.z).add(vector.scale(0.01));
		artShadow.material=item_shadow_material;
		artShadow.isPickable = false;
	}

	//the position is shifted away from the wall in the direction of the item vector (normal)
	item.position=new BABYLON.Vector3(item_position.x, item_position.y, item_position.z).add(vector.scale(3*item_separation/2));
	item.checkCollisions= true;
	if (material!=  undefined){
		item.material=material;
		item.material.specularColor=new BABYLON.Color3(0,0,0);

	}

	let item2 = BABYLON.MeshBuilder.CreateBox("frame_" + name, {
		size: 1,
		updatable: true
	}, scene);

	item2.position = new BABYLON.Vector3(item_position.x, item_position.y, item_position.z).add(vector.scale(item_separation/2-0.001));
	item2.rotate(BABYLON.Axis.Y,  Math.acos(BABYLON.Vector3.Dot(vector, north_vector)), BABYLON.Space.LOCAL);
	item2.scaling = new BABYLON.Vector3(item_size.width+margin, item_size.height+margin, item_separation);
	item2.isPickable = false;

	item.computeWorldMatrix(true);
	var iwm = item.getWorldMatrix();
	var ipos = new BABYLON.Vector3();
	var irot = new BABYLON.Quaternion();
	var iscl = new BABYLON.Vector3();
	iwm.decompose(iscl, irot, ipos);

	var artRoot = new BABYLON.TransformNode("artgrp_" + name, scene);
	artRoot.metadata = artRoot.metadata || {};
	artRoot.metadata.openvgalArtworkRoot = true;
	artRoot.metadata.openvgalPictureMeshName = name;
	artRoot.metadata.openvgalBasePlaneW = item_size.width;
	artRoot.metadata.openvgalBasePlaneH = item_size.height;
	artRoot.metadata.openvgalFrameMargin = margin;
	artRoot.metadata.openvgalItemSeparation = item_separation;
	artRoot.metadata.openvgalShadowScale = shadow_scale;
	artRoot.position.copyFrom(ipos);
	artRoot.rotationQuaternion = irot.clone();
	artRoot.scaling.set(1, 1, 1);

	item.parent = artRoot;
	item.position.set(0, 0, 0);
	item.rotationQuaternion = new BABYLON.Quaternion(0, 0, 0, 1);
	item.rotation.set(0, 0, 0);
	item.scaling.copyFrom(iscl);

	openvgal_parentKeepWorldPose(item2, artRoot);
	if (artShadow) openvgal_parentKeepWorldPose(artShadow, artRoot);

	return item
}

/**
 * After diffuse texture loads: match plane + frame + shadow + plaque width to native image aspect;
 * keeps wall-space height (scaled_height) and adjusts horizontal size (same rule as replace-image).
 */
function openvgalApplyNativeAspectFromLoadedTexture(scene, pictureMeshName, planeWidthJson, planeHeightJson, tex) {
	if (!scene || !tex) return;
	var sz = typeof tex.getSize === "function" ? tex.getSize() : null;
	var tw = sz && sz.width > 0 ? sz.width : 1;
	var th = sz && sz.height > 0 ? sz.height : 1;
	if (tw < 1 || th < 1) return;
	var aspect = tw / th;
	if (!isFinite(aspect) || aspect <= 0) return;
	var sx = (planeHeightJson * aspect) / planeWidthJson;
	if (!isFinite(sx) || sx <= 0) return;

	var pic = scene.getMeshByName(pictureMeshName);
	if (!pic) return;
	pic.scaling.x = sx;
	pic.scaling.y = 1;

	var frame = scene.getMeshByName("frame_" + pictureMeshName);
	if (frame) {
		frame.scaling.x = planeWidthJson * sx + margin;
		frame.scaling.y = planeHeightJson + margin;
		frame.scaling.z = item_separation;
	}
	var sh = scene.getMeshByName("artshadow_" + pictureMeshName);
	if (sh) sh.scaling.x *= sx;

	var artRoot = scene.getNodeByName("artgrp_" + pictureMeshName);
	if (artRoot) {
		artRoot.metadata = artRoot.metadata || {};
		artRoot.metadata.openvgalBasePlaneW = planeHeightJson * aspect;
		artRoot.metadata.openvgalBasePlaneH = planeHeightJson;
	}

	var plaque = scene.getMeshByName("lbl_plaque_" + pictureMeshName);
	if (plaque) plaque.scaling.x = sx;

	if (pic.refreshBoundingInfo) pic.refreshBoundingInfo(true);
	if (frame && frame.refreshBoundingInfo) frame.refreshBoundingInfo(true);
}

function populate_template(config_file, room_name,scene){

    var _pt = document.getElementById('plaquesToggle');
    var showPlaques = _pt ? _pt.checked : (config_file["Technical"]["show_plaques"] === true);
    let item_size=config_file["Technical"]["scaleFactor"];		 //parameter controlling the scale of the items
	
	const vector_n=new BABYLON.Vector3(0, 0, 1);
	const vector_s=new BABYLON.Vector3(0, 0, -1);
	const vector_e=new BABYLON.Vector3(1, 0, 0);
	const vector_w=new BABYLON.Vector3(-1, 0, 0);
	
	//position the items
	// get all the non image items
	var gallery=config_file[room_name];
	var dict_items=Object.keys(gallery).filter(key => gallery[key]["resource_type"]== "image");
	num_items=dict_items.length;

	//get frame shadow material
	var shadow_texture = new BABYLON.Texture(materials_folder +"/shadow.png", scene, false, BABYLON.Texture.LINEAR_LINEAR);
	shadow_texture.hasAlpha=true;
	
	var item_shadow_material = scene.getMaterialByName && scene.getMaterialByName("MAT_Art_Shadow_Vignette");
	if (!item_shadow_material) {
		item_shadow_material = new BABYLON.StandardMaterial("MAT_Art_Shadow_Vignette", scene);
		item_shadow_material.specularColor=new BABYLON.Color3(0,0,0);
		item_shadow_material.diffuseTexture = shadow_texture;
		item_shadow_material.useAlphaFromDiffuseTexture = true;
	}
	
	let i=3
	for (var item of dict_items){
		//get location
		let location=JSON.parse(gallery[item]["location"])

		//get material
		let items_material=new BABYLON.StandardMaterial("item_mat_"+ item);
		items_material.freeze();
		items_material.specularColor=new BABYLON.Color3(0,0,0);
		items_material.maxSimultaneousLights=max_lights;
		let tex=new BABYLON.Texture(window.resolveImageUrl(gallery[item]["resource"]), scene);
		items_material.diffuseTexture=tex;
		items_material.emissiveColor=new BABYLON.Color3(1, 1, 1);
		items_material.disableLighting=true;

		//get orientation
		let orientation=JSON.parse(gallery[item]["vector"])
		orientation=new BABYLON.Vector3(orientation[0], 0, orientation[1])

		//get sizse
		scaled_width=item_size*gallery[item]["width"];
		scaled_height=item_size*gallery[item]["height"];

		//notice that y and z are flippped
		var meshName = item + "_" + i;
		var pictureMesh = item_builder(meshName ,{x:location[0], y:location[2], z:location[1]}, {width:scaled_width, height:scaled_height}, orientation, items_material, scene, item_shadow_material);
		var artRootForPlaque = pictureMesh && pictureMesh.parent ? pictureMesh.parent : null;

		//plaque below artwork (only if metadata has content beyond the ID prefix); parent to art group so it moves with nudge/scale
		if (gallery[item]["metadata"]) {
			plaque_builder(meshName, {x:location[0], y:location[2], z:location[1]}, {width:scaled_width, height:scaled_height}, orientation, gallery[item]["metadata"], scene, artRootForPlaque);
		}

		//update loading bar in sync loop so browser can paint
		const round_per=Math.round(((i - 2) / num_items) * 100);
		document.getElementById("percentLoaded_artwork").textContent = `${round_per}%`;
		document.getElementById("loadingBar_artwork").style.width =`${round_per}%`;

		//trigger reset when texture actually loads; correct plane aspect to native texture pixels
		tex.onLoadObservable.add(((j, mname, pw, ph, tref) => {
			return function () {
				openvgalApplyNativeAspectFromLoadedTexture(scene, mname, pw, ph, tref);
				percentage_artwork=percentage_artwork + j;
				if (Math.round(percentage_artwork) >= 100){
					reset_loadbar();
				}
			};
		})(100/num_items, meshName, scaled_width, scaled_height, tex));


		i=i+1;
	}
	
	if (dict_items.length>0)	{
		var baseFrameMat = BJS_materials[frame_material];
		for (var mi = 0; mi < scene.meshes.length; mi++) {
			var fm = scene.meshes[mi];
			if (fm.name.indexOf("frame_") === 0) {
				fm.createNormals(true);
				if (baseFrameMat && typeof baseFrameMat.clone === "function") {
					var fid = "MAT_Art_Frame_" + fm.name.replace(/[^a-zA-Z0-9._-]/g, "_");
					if (!BJS_materials[fid]) {
						try {
							BJS_materials[fid] = baseFrameMat.clone(fid);
						} catch (eF) {
							fm.material = baseFrameMat;
							fm.alwaysSelectAsActiveMesh = true;
							continue;
						}
					}
					fm.material = BJS_materials[fid];
				} else if (baseFrameMat) {
					fm.material = baseFrameMat;
				}
				fm.alwaysSelectAsActiveMesh = true;
			}
		}
		var archFrames = scene.getMeshByName("frames");
		if (archFrames && baseFrameMat) {
			archFrames.createNormals(true);
			var archFid = "MAT_Art_Frame_glb_frames";
			if (typeof baseFrameMat.clone === "function") {
				if (!BJS_materials[archFid]) {
					try {
						BJS_materials[archFid] = baseFrameMat.clone(archFid);
					} catch (eA) {
						archFrames.material = baseFrameMat;
						archFrames.alwaysSelectAsActiveMesh = true;
					}
				}
				if (BJS_materials[archFid]) archFrames.material = BJS_materials[archFid];
			} else {
				archFrames.material = baseFrameMat;
			}
			archFrames.alwaysSelectAsActiveMesh = true;
		}
		let shadowMesh=scene.getMeshByName("shadows");
		if (shadowMesh) shadowMesh.alwaysSelectAsActiveMesh=true;
	} else {
		reset_loadbar();
	}

	// Set plaque visibility from toggle state (merged mesh and/or per-artwork lbl_plaque_*)
	var plaqueMesh = scene.getMeshByName("plaques");
	if (plaqueMesh) {
		plaqueMesh.isVisible = showPlaques;
		plaqueMesh.alwaysSelectAsActiveMesh=true;
	}
	for (var pi = 0; pi < scene.meshes.length; pi++) {
		var pm = scene.meshes[pi];
		if (pm.name.indexOf("lbl_plaque_") === 0) {
			pm.isVisible = showPlaques;
			pm.alwaysSelectAsActiveMesh = true;
		}
	}
	

	
	//locate doors in the json file
	var renamed_doors=0;
	dict_items=Object.keys(gallery).filter(key => gallery[key]["resource_type"]== "door");
	max_doors=dict_items.length;
	
	//go through the mesh check for doors and replace materials
	scene.meshes.map((mesh) => {

		if (mesh.material != null) {
			var mn = mesh.material.name;
			var key = typeof openvgalResolveMaterialKey === "function" ? openvgalResolveMaterialKey(mn) : mn;
			if (typeof BJS_materials[key] !== "undefined") {
				console.log("updating material " + mn + " -> " + key);
				mesh.material = BJS_materials[key];
				mesh.alwaysSelectAsActiveMesh = true;
			}
		}
		
		if (regul_exp_door.test(mesh.name)){
			if (renamed_doors >= max_doors){ //delete the door from the mesh
				mesh.name="dummydoor" + renamed_doors;
								
			} else {
				mesh.name="d_" + dict_items[renamed_doors] + "_" + renamed_doors;






				mesh.scaling.y = 2.07; // Adjusted height to prevent ceiling collision
				mesh.scaling.x = 1.28; // The width you liked
				mesh.scaling.z = 0.15; // Keeping that thickness



				normals = mesh.getVerticesData(BABYLON.VertexBuffer.NormalKind);
				normal = new BABYLON.Vector3(normals[0], normals[1], normals[2]);

				//put text
				text3D_builder(dict_items[renamed_doors].replace("#", " "), mesh.position, normal, mesh.parent, scene);
				
			}
			renamed_doors++;
		}
	});
	
	if (renamed_doors < max_doors){
		console.log("ERROR: Some doors in the json are not present in the template");
	}

		

	
	//remove replaced materials (template GLB leftovers; active mats live in BJS_materials)
	scene.materials.forEach(material => {
		var n = material.name || "";
		if (n.startsWith("BJS_") || n.startsWith("rBJS_")) {
			try { material.dispose(); } catch (eD) {}
		}
	});
	

}	


function reset_loadbar(){
	percentage_materials=0;
	percentage_template=0;
	percentage_artwork=0;	
	document.getElementById("loader").style.display = "none";
	document.getElementById("loader").id= "loaded";
	document.getElementById("percentLoaded_template").textContent = `${percentage_template}%`;
	document.getElementById("loadingBar_template").style.width =`${percentage_template}%`;
	document.getElementById("percentLoaded_materials").textContent = `${percentage_materials}%`;
	document.getElementById("loadingBar_materials").style.width =`${percentage_materials}%`;
	document.getElementById("percentLoaded_artwork").textContent = `${percentage_artwork}%`;
	document.getElementById("loadingBar_artwork").style.width =`${percentage_artwork}%`;
}

