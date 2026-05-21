import "./ui/CustomDragandDrop.css";
import { Component } from "react";

const STORAGE_KEYS = {
    listViewItems: "customDragandDrop.listViewItems",
    treeData: "customDragandDrop.treeData"
};

export class CustomDragandDrop extends Component {
    constructor(props) {
        super(props);

        this.state = {
            listViewItems: [],
            treeData: [],
            draggedItem: null,
            draggedItemType: null,
            renderError: null
        };

        this.handleDragStart = this.handleDragStart.bind(this);
        this.handleDragOver = this.handleDragOver.bind(this);
        this.handleDrop = this.handleDrop.bind(this);
        this.handleListDrop = this.handleListDrop.bind(this);
        this.handleDragEnd = this.handleDragEnd.bind(this);
        this.toggleNode = this.toggleNode.bind(this);
    }

    componentDidMount() {
        this.refreshData(this.props);
    }

    componentDidUpdate(prevProps) {
        if (
            this.datasourceChanged(prevProps.listViewDatasource, this.props.listViewDatasource) ||
            this.datasourceChanged(prevProps.treeViewDatasource, this.props.treeViewDatasource) ||
            prevProps.treeNodes !== this.props.treeNodes ||
            prevProps.listViewNameAttribute !== this.props.listViewNameAttribute ||
            prevProps.treeViewNameAttribute !== this.props.treeViewNameAttribute ||
            prevProps.treeViewParentAttribute !== this.props.treeViewParentAttribute ||
            prevProps.treeViewParentAssociation !== this.props.treeViewParentAssociation
        ) {
            this.refreshData(this.props);
        }
    }

    refreshData(props) {
        try {
            this.setState({
                listViewItems: this.getListViewItems(props),
                treeData: this.getTreeData(props),
                renderError: null
            });
        } catch (error) {
            console.warn("Unable to refresh custom drag and drop data", error);
            this.setState({
                listViewItems: [],
                treeData: [],
                renderError: error
            });
        }
    }

    datasourceChanged(previousDatasource, nextDatasource) {
        return (
            previousDatasource !== nextDatasource ||
            previousDatasource?.status !== nextDatasource?.status ||
            previousDatasource?.items !== nextDatasource?.items
        );
    }

    getDatasourceItems(datasource) {
        if (!datasource) {
            return null;
        }

        if (datasource.status && datasource.status !== "available") {
            return null;
        }

        if (Array.isArray(datasource)) {
            return datasource;
        }

        if (Array.isArray(datasource.items)) {
            return datasource.items;
        }

        if (Array.isArray(datasource.data)) {
            return datasource.data;
        }

        return null;
    }

    getStoredData(key) {
        try {
            if (typeof window === "undefined" || !window.localStorage) {
                return null;
            }

            const value = window.localStorage.getItem(key);
            return value ? JSON.parse(value) : null;
        } catch (error) {
            console.warn(`Unable to read ${key} from localStorage`, error);
            return null;
        }
    }

    setStoredData(key, value) {
        try {
            if (typeof window !== "undefined" && window.localStorage) {
                window.localStorage.setItem(key, JSON.stringify(value));
            }
        } catch (error) {
            console.warn(`Unable to save ${key} to localStorage`, error);
        }
    }

    getItemId(item) {
        return String(item?.id || item?.guid || item?.mxid || JSON.stringify(item));
    }

    toDisplayText(value, fallback) {
        const resolvedValue = value?.displayValue ?? value?.value ?? value ?? fallback;

        if (resolvedValue === null || resolvedValue === undefined) {
            return fallback;
        }

        if (
            typeof resolvedValue === "string" ||
            typeof resolvedValue === "number" ||
            typeof resolvedValue === "boolean"
        ) {
            return String(resolvedValue);
        }

        return fallback;
    }

    getAttributeValue(attribute, item, fallback) {
        try {
            if (attribute?.get) {
                const value = attribute.get(item);
                return this.toDisplayText(value, fallback);
            }

            if (typeof attribute === "string" && item && Object.prototype.hasOwnProperty.call(item, attribute)) {
                return this.toDisplayText(item[attribute], fallback);
            }
        } catch (error) {
            console.warn("Unable to read attribute value", error);
        }

        return fallback;
    }

    getTemplateValue(template, item, fallback) {
        try {
            if (template?.get) {
                return this.toDisplayText(template.get(item), fallback);
            }
        } catch (error) {
            console.warn("Unable to read template value", error);
        }

        return this.getAttributeValue(template, item, fallback);
    }

    getReferenceId(referenceValue) {
        const value = referenceValue?.value ?? referenceValue;

        if (!value) {
            return "";
        }

        if (Array.isArray(value)) {
            return this.getReferenceId(value[0]);
        }

        if (typeof value === "string" || typeof value === "number") {
            return String(value);
        }

        return String(value.id || value.guid || value.mxid || "");
    }

    getParentId(parentProperty, item) {
        if (!parentProperty) {
            return "";
        }

        try {
            if (parentProperty.get) {
                return this.getReferenceId(parentProperty.get(item));
            }
        } catch (error) {
            console.warn("Unable to read parent association value", error);
        }

        return this.getAttributeValue(parentProperty, item, "");
    }

    isSameDatasource(leftDatasource, rightDatasource) {
        if (!leftDatasource || !rightDatasource) {
            return false;
        }

        if (leftDatasource === rightDatasource) {
            return true;
        }

        return Boolean(leftDatasource.dataSourceId && leftDatasource.dataSourceId === rightDatasource.dataSourceId);
    }

    getParentProperty(props, treeNode) {
        if (treeNode?.parentAssociation) {
            return treeNode.parentAssociation;
        }

        if (!treeNode) {
            return props.treeViewParentAssociation || props.treeViewParentAttribute;
        }

        if (this.isSameDatasource(treeNode.dataSource, props.treeViewDatasource)) {
            return props.treeViewParentAssociation || props.treeViewParentAttribute;
        }

        return null;
    }

    getPrimaryTreeNodeConfig(props) {
        return Array.isArray(props.treeNodes) && props.treeNodes.length > 0 ? props.treeNodes[0] : null;
    }

    getTreeNodeDatasource(props) {
        return this.getPrimaryTreeNodeConfig(props)?.dataSource || props.treeViewDatasource;
    }

    getSerializableListItems(items) {
        return items.map(item => ({
            id: item.id,
            name: this.toDisplayText(item.name, item.id)
        }));
    }

    getSerializableTreeData(treeData) {
        return treeData.map(node => ({
            id: node.id,
            name: this.toDisplayText(node.name, node.id),
            expanded: node.expanded,
            children: this.getSerializableTreeData(node.children || [])
        }));
    }

    getListViewItems(props) {
        const items = this.getDatasourceItems(props.listViewDatasource);

        if (items) {
            if (items.length > 0) {
                const listViewItems = items.map(item => ({
                    id: this.getItemId(item),
                    name: this.getAttributeValue(
                        props.listViewNameAttribute,
                        item,
                        item.name || item.Name || this.getItemId(item)
                    ),
                    originalItem: item
                }));

                this.setStoredData(STORAGE_KEYS.listViewItems, this.getSerializableListItems(listViewItems));
                return listViewItems;
            }

            this.setStoredData(STORAGE_KEYS.listViewItems, []);
            return [];
        }

        const storedListViewItems = this.getStoredData(STORAGE_KEYS.listViewItems);
        if (storedListViewItems) {
            return this.getSerializableListItems(storedListViewItems);
        }

        return [
            { id: "item1", name: "Item 1" },
            { id: "item2", name: "Item 2" },
            { id: "item3", name: "Item 3" },
            { id: "item4", name: "Item 4" },
            { id: "item5", name: "Item 5" }
        ];
    }

    getTreeData(props) {
        const treeNode = this.getPrimaryTreeNodeConfig(props);
        const items = this.getDatasourceItems(this.getTreeNodeDatasource(props));

        if (items) {
            const nameAttr = treeNode ? treeNode.headerCaption : props.treeViewNameAttribute;
            const parentProperty = this.getParentProperty(props, treeNode);
            const expanded = treeNode?.startExpanded ?? false;

            if (items.length > 0) {
                const treeData = parentProperty
                    ? this.buildHierarchicalTree(items, nameAttr, parentProperty, expanded)
                    : items.map(item => ({
                          id: this.getItemId(item),
                          name: this.getTemplateValue(nameAttr, item, item.name || item.Name || this.getItemId(item)),
                          expanded,
                          children: [],
                          originalItem: item
                      }));

                this.setStoredData(STORAGE_KEYS.treeData, this.getSerializableTreeData(treeData));
                return treeData;
            }

            this.setStoredData(STORAGE_KEYS.treeData, []);
            return [];
        }

        const storedTreeData = this.getStoredData(STORAGE_KEYS.treeData);
        if (storedTreeData) {
            return this.getSerializableTreeData(storedTreeData);
        }

        return [
            {
                id: "node1",
                name: "Node 1",
                expanded: true,
                children: [
                    { id: "node1-1", name: "Child 1.1", children: [] },
                    { id: "node1-2", name: "Child 1.2", children: [] }
                ]
            },
            {
                id: "node2",
                name: "Node 2",
                expanded: false,
                children: [{ id: "node2-1", name: "Child 2.1", children: [] }]
            },
            {
                id: "node3",
                name: "Node 3",
                expanded: false,
                children: []
            }
        ];
    }

    buildHierarchicalTree(items, nameAttr, parentProperty, expanded = false) {
        const itemMap = new Map();
        const rootItems = [];

        items.forEach(item => {
            const id = this.getItemId(item);
            itemMap.set(id, {
                id,
                name: this.getTemplateValue(nameAttr, item, id),
                expanded,
                children: [],
                originalItem: item,
                parentId: this.getParentId(parentProperty, item)
            });
        });

        items.forEach(item => {
            const node = itemMap.get(this.getItemId(item));
            const parentId = this.getParentId(parentProperty, item);

            if (parentId && itemMap.has(parentId)) {
                itemMap.get(parentId).children.push(node);
            } else {
                rootItems.push(node);
            }
        });

        return rootItems;
    }

    handleDragStart(e, item, type) {
        this.setState({
            draggedItem: item,
            draggedItemType: type
        });
        e.dataTransfer.effectAllowed = "copy";
    }

    handleDragOver(e) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
    }

    handleDrop(e, targetNode) {
        e.preventDefault();
        const { draggedItem, draggedItemType, treeData } = this.state;

        if (draggedItemType === "listview" && targetNode) {
            const newTreeData = this.addItemToTree(treeData, targetNode.id, draggedItem);
            this.setStoredData(STORAGE_KEYS.treeData, this.getSerializableTreeData(newTreeData));
            this.setState({
                treeData: newTreeData,
                draggedItem: null,
                draggedItemType: null
            });
        }
    }

    handleListDrop(e) {
        e.preventDefault();
        const { draggedItem, draggedItemType, listViewItems } = this.state;

        if (draggedItemType === "treeview" && draggedItem) {
            const newListItem = {
                id: `tree-${draggedItem.id}-${Date.now()}`,
                name: draggedItem.name,
                originalItem: draggedItem.originalItem
            };
            const newListViewItems = [...listViewItems, newListItem];

            this.setStoredData(STORAGE_KEYS.listViewItems, this.getSerializableListItems(newListViewItems));
            this.setState({
                listViewItems: newListViewItems,
                draggedItem: null,
                draggedItemType: null
            });
        }
    }

    handleDragEnd() {
        this.setState({
            draggedItem: null,
            draggedItemType: null
        });
    }

    addItemToTree(tree, targetNodeId, item) {
        return tree.map(node => {
            if (node.id === targetNodeId) {
                const newItem = {
                    id: `new-${Date.now()}`,
                    name: item.name,
                    children: []
                };
                return {
                    ...node,
                    children: [...node.children, newItem],
                    expanded: true
                };
            }
            if (node.children && node.children.length > 0) {
                return {
                    ...node,
                    children: this.addItemToTree(node.children, targetNodeId, item)
                };
            }
            return node;
        });
    }

    toggleNode(nodeId) {
        const toggleNodeInTree = tree =>
            tree.map(node => {
                if (node.id === nodeId) {
                    return { ...node, expanded: !node.expanded };
                }
                if (node.children && node.children.length > 0) {
                    return {
                        ...node,
                        children: toggleNodeInTree(node.children)
                    };
                }
                return node;
            });

        const treeData = toggleNodeInTree(this.state.treeData);
        this.setStoredData(STORAGE_KEYS.treeData, this.getSerializableTreeData(treeData));
        this.setState({
            treeData
        });
    }

    renderTreeNode(node, level = 0) {
        const paddingLeft = level * 20;

        return (
            <div key={node.id} className="tree-node">
                <div
                    className="tree-node-content"
                    style={{ paddingLeft: `${paddingLeft}px` }}
                    draggable
                    onDragStart={e => this.handleDragStart(e, node, "treeview")}
                    onDragEnd={this.handleDragEnd}
                >
                    {node.children && node.children.length > 0 && (
                        <span
                            className={`tree-toggle ${node.expanded ? "expanded" : "collapsed"}`}
                            onClick={() => this.toggleNode(node.id)}
                        >
                            {node.expanded ? "v" : ">"}
                        </span>
                    )}
                    <span className="tree-node-name">{node.name}</span>
                </div>
                {node.expanded && node.children && node.children.length > 0 && (
                    <div className="tree-children">
                        {node.children.map(child => this.renderTreeNode(child, level + 1))}
                    </div>
                )}
            </div>
        );
    }

    render() {
        return (
            <div className="custom-drag-drop-container" style={this.props.style}>
                <div className="left-panel">
                    <h3>ListView Drop Target</h3>
                    <div className="list-view" onDragOver={this.handleDragOver} onDrop={this.handleListDrop}>
                        {this.state.listViewItems.map(item => (
                            <div key={item.id} className="list-item">
                                {item.name}
                            </div>
                        ))}
                    </div>
                </div>
                <div className="right-panel">
                    <h3>TreeView Drag Source</h3>
                    <div className="tree-view">{this.state.treeData.map(node => this.renderTreeNode(node))}</div>
                </div>
            </div>
        );
    }
}
